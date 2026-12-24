using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Hubertech.SteamFinder.Core;
using Microsoft.Extensions.Logging;

namespace Hubertech.SteamFinder.Ingest;

public sealed class IngestPipeline(
    IAppIdSource appIds, ISteamCatalogClient steam, GameRepository games, ILogger logger)
{
    private const string PositionKey = "steamspy_position";
    private const string LastFullSyncKey = "last_full_sync_utc";

    /// <summary>Consecutive missing pages, and then rounds, needed to accept that the list has ended.</summary>
    private const int EndConfirmations = 3;

    /// <summary>Consecutive failed pages after which a round gives up moving forward.</summary>
    private const int MaxFailedRun = 25;

    private int _examined, _firstPass, _saved, _removed;

    /// <summary>
    /// Sweeps the top <paramref name="pages"/> pages. The position moves only after a batch is fully stored,
    /// so an interrupted run repeats at most one batch.
    /// </summary>
    public async Task SyncCatalogAsync(int pages, int? limit, bool restart, CancellationToken ct)
    {
        var position = restart ? null : LoadPosition();
        // Left over from a sweep of more pages, or from a full sweep that skipped some.
        if (position?.Page >= pages || position?.Skipped is { Count: > 0 }) position = null;
        logger.LogInformation("Starting at page {Page}, game {Offset}", position?.Page ?? 0, position?.Offset ?? 0);

        var tagNames = await steam.GetTagNamesAsync(ct);
        for (int page = position?.Page ?? 0; page < pages; page++)
        {
            if (position?.Page != page)
            {
                position = new SweepPosition(page, 0, await appIds.GetPageAsync(page, ct));
                SavePosition(position);
            }

            position = await FinishPageAsync(position, limit, tagNames, ct);
            bool finished = position.Offset == position.AppIds.Count && page == pages - 1;
            if (_examined >= limit && !finished)
            {
                LogSummary($"Limit reached; the next run continues at page {page}, game {position.Offset}");
                return;
            }
        }

        CompleteSweep($"Sweep of {pages} page(s) complete");
    }

    /// <summary>
    /// Sweeps every page, however long that takes. Pages fail independently, so a failing page is skipped,
    /// remembered and tried again in the next round.
    /// </summary>
    public async Task SyncWholeCatalogAsync(int? limit, bool restart, TimeSpan retryDelay, CancellationToken ct)
    {
        if (restart) SavePosition(null);
        for (int endRounds = 0; ;)
        {
            int examinedBefore = _examined;
            try
            {
                bool atEnd = await SweepRoundAsync(limit, ct);
                if (_examined >= limit)
                {
                    LogSummary("Limit reached; the next run continues from here");
                    return;
                }

                endRounds = !atEnd ? 0 : _examined > examinedBefore ? 1 : endRounds + 1;
                if (endRounds == EndConfirmations)
                {
                    CompleteSweep("Full catalog complete");
                    return;
                }
            }
            catch (SteamApiException ex)
            {
                endRounds = 0;
                logger.LogWarning("{Message}", ex.Message);
            }

            logger.LogInformation("Progress is saved; next round in {Minutes:0.#} minutes. Pages still to retry: {Pages}",
                retryDelay.TotalMinutes, string.Join(", ", LoadPosition()?.Skipped ?? []));
            await Task.Delay(retryDelay, ct);
        }
    }

    /// <summary>
    /// Finishes the current page, retries skipped pages, then moves forward.
    /// Returns true if nothing is left to retry and the list seems to have ended.
    /// </summary>
    private async Task<bool> SweepRoundAsync(int? limit, CancellationToken ct)
    {
        var tagNames = await steam.GetTagNamesAsync(ct);
        var position = LoadPosition() ?? new SweepPosition(-1, 0, []);
        position = await FinishPageAsync(position, limit, tagNames, ct);

        foreach (int page in position.Skipped ?? [])
        {
            if (_examined >= limit) return false;
            if ((await TryGetPageAsync(page, ct)).AppIds is not { } ids) continue;
            position = new SweepPosition(page, 0, ids, [.. position.Skipped!.Where(p => p != page)], position.NextPage);
            SavePosition(position);
            position = await FinishPageAsync(position, limit, tagNames, ct);
        }

        // Failed pages count as skipped only once a later page works; until then the list may simply have ended.
        List<int> failed = [];
        int unavailable = 0;
        for (int page = position.NextPage; unavailable < EndConfirmations && failed.Count < MaxFailedRun; page++)
        {
            if (_examined >= limit) return false;
            var (ids, pastEnd) = await TryGetPageAsync(page, ct);
            if (ids is null)
            {
                failed.Add(page);
                unavailable = pastEnd ? unavailable + 1 : 0;
                continue;
            }

            position = new SweepPosition(page, 0, ids, [.. position.Skipped ?? [], .. failed], page + 1);
            failed.Clear();
            unavailable = 0;
            SavePosition(position);
            position = await FinishPageAsync(position, limit, tagNames, ct);
        }

        return unavailable == EndConfirmations && failed.Count == EndConfirmations && position.Skipped is not { Count: > 0 };
    }

    private async Task<(IReadOnlyList<int>? AppIds, bool PastEnd)> TryGetPageAsync(int page, CancellationToken ct)
    {
        try
        {
            var ids = await appIds.GetPageAsync(page, ct);
            logger.LogInformation("Page {Page}: {Count} games", page, ids.Count);
            return (ids, false);
        }
        catch (SteamApiException ex)
        {
            logger.LogWarning("Page {Page} skipped for now: {Message}", page, ex.Message);
            return (null, ex is PageUnavailableException);
        }
    }

    /// <summary>Processes the rest of the page, or as much as the limit allows.</summary>
    private async Task<SweepPosition> FinishPageAsync(
        SweepPosition position, int? limit, IReadOnlyDictionary<int, string> tagNames, CancellationToken ct)
    {
        while (position.Offset < position.AppIds.Count && !(_examined >= limit))
        {
            int size = Math.Min(steam.MaxBatchSize, limit - _examined ?? int.MaxValue);
            int[] batch = [.. position.AppIds.Skip(position.Offset).Take(size)];
            await ProcessBatchAsync(batch, tagNames, ct);
            position = position with { Offset = position.Offset + batch.Length };
            SavePosition(position);
        }

        return position;
    }

    /// <summary>Syncs specific apps without touching the sweep position.</summary>
    public async Task SyncAppsAsync(IReadOnlyList<int> selected, CancellationToken ct)
    {
        var tagNames = await steam.GetTagNamesAsync(ct);
        foreach (int[] batch in selected.Chunk(steam.MaxBatchSize))
            await ProcessBatchAsync(batch, tagNames, ct);
        LogSummary("Done");
    }

    private async Task ProcessBatchAsync(int[] batch, IReadOnlyDictionary<int, string> tagNames, CancellationToken ct)
    {
        foreach (var item in await steam.GetItemsAsync(batch, ct))
        {
            if (!item.IsGame || !item.IsWindows
                || !ReviewRules.PassesFirstPass(item.ApproxReviewCount, item.ApproxPercentPositive))
            {
                Remove(item.AppId);
                continue;
            }

            _firstPass++;
            var exact = await steam.GetExactReviewsAsync(item.AppId, ct);
            if (exact is null)
            {
                logger.LogWarning("{AppId} {Name}: no exact review counts; skipped", item.AppId, item.Name);
                continue;
            }

            bool qualifies = ReviewRules.Qualifies(exact);
            logger.LogInformation(
                "{Result} {AppId} {Name}: GetItems {Approx} ({ApproxPct}%), exact {Exact} ({ExactPct:0.00}%)",
                qualifies ? "keep" : "drop", item.AppId, item.Name,
                item.ApproxReviewCount, item.ApproxPercentPositive, exact.Total, exact.PositivePct);
            if (!qualifies)
            {
                Remove(item.AppId);
                continue;
            }

            games.Save(new Game(
                item.AppId, item.Name, item.ReleaseDate, item.PriceCents, item.DiscountPct, exact,
                item.ShortDescription, item.HeaderImage, item.TrailerUrl,
                [.. item.Tags.Where(t => tagNames.ContainsKey(t.TagId))
                    .Select(t => new GameTag(t.TagId, tagNames[t.TagId], t.Weight))]), DateTime.UtcNow);
            _saved++;
        }

        _examined += batch.Length;
        logger.LogInformation("Examined {Examined}, first pass {FirstPass}, saved {Saved}", _examined, _firstPass, _saved);
    }

    private void CompleteSweep(string outcome)
    {
        SavePosition(null);
        games.SetState(LastFullSyncKey, DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture), DateTime.UtcNow);
        LogSummary(outcome);
    }

    private void Remove(int appId)
    {
        if (games.Remove(appId)) _removed++;
    }

    private SweepPosition? LoadPosition() =>
        games.GetState(PositionKey) is { } json ? JsonSerializer.Deserialize<SweepPosition?>(json) : null;

    private void SavePosition(SweepPosition? position) =>
        games.SetState(PositionKey, JsonSerializer.Serialize(position), DateTime.UtcNow);

    private void LogSummary(string outcome) => logger.LogInformation(
        "{Outcome}. Examined {Examined}, first pass {FirstPass}, saved {Saved}, removed {Removed}",
        outcome, _examined, _firstPass, _saved, _removed);

    /// <summary>Keeps the page's IDs: SteamSpy's order shifts daily, and a resumed run need not request it again.</summary>
    /// <param name="Skipped">Pages a full sweep still has to retry.</param>
    /// <param name="Next">Where a full sweep moves on, if not at the following page.</param>
    private sealed record SweepPosition(
        int Page, int Offset, IReadOnlyList<int> AppIds, IReadOnlyList<int>? Skipped = null, int? Next = null)
    {
        [JsonIgnore]
        public int NextPage => Next ?? Page + 1;
    }
}
