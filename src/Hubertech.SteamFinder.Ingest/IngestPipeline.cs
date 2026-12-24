using System.Globalization;
using System.Text.Json;
using Hubertech.SteamFinder.Core;
using Microsoft.Extensions.Logging;

namespace Hubertech.SteamFinder.Ingest;

public sealed class IngestPipeline(
    IAppIdSource appIds, ISteamCatalogClient steam, GameRepository games, ILogger logger)
{
    private const string PositionKey = "steamspy_position";
    private const string LastFullSyncKey = "last_full_sync_utc";

    private int _examined, _firstPass, _saved, _removed;

    /// <summary>
    /// Sweeps the top <paramref name="pages"/> pages. The position moves only after a batch is fully stored,
    /// so an interrupted run repeats at most one batch.
    /// </summary>
    public async Task SyncCatalogAsync(int pages, int? limit, bool restart, CancellationToken ct)
    {
        var position = restart ? null : LoadPosition();
        if (position?.Page >= pages) position = null; // Left over from a sweep of more pages.
        logger.LogInformation("Starting at page {Page}, game {Offset}", position?.Page ?? 0, position?.Offset ?? 0);

        var tagNames = await steam.GetTagNamesAsync(ct);
        for (int page = position?.Page ?? 0; page < pages; page++)
        {
            if (position?.Page != page)
            {
                position = new SweepPosition(page, 0, await appIds.GetPageAsync(page, ct));
                SavePosition(position);
            }

            while (position.Offset < position.AppIds.Count)
            {
                int size = Math.Min(steam.MaxBatchSize, limit - _examined ?? int.MaxValue);
                int[] batch = [.. position.AppIds.Skip(position.Offset).Take(size)];
                await ProcessBatchAsync(batch, tagNames, ct);
                position = position with { Offset = position.Offset + batch.Length };
                SavePosition(position);

                bool finished = position.Offset == position.AppIds.Count && page == pages - 1;
                if (_examined >= limit && !finished)
                {
                    LogSummary($"Limit reached; the next run continues at page {page}, game {position.Offset}");
                    return;
                }
            }
        }

        SavePosition(null);
        games.SetState(LastFullSyncKey, DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture), DateTime.UtcNow);
        LogSummary($"Sweep of {pages} page(s) complete");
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
    private sealed record SweepPosition(int Page, int Offset, IReadOnlyList<int> AppIds);
}
