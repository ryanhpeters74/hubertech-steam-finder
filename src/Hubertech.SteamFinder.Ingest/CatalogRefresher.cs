using System.Globalization;
using Hubertech.SteamFinder.Core;

namespace Hubertech.SteamFinder.Ingest;

public enum RefreshPhase { Prices, Reviews }

/// <summary>Updates the games already in the catalog straight from Steam. Finding new games is the sweep's job.</summary>
public sealed class CatalogRefresher(ISteamCatalogClient steam, GameRepository games, SteamFinderDatabase database)
{
    public const string PricesSyncedKey = "last_price_sync_utc";
    private const string ReviewPositionKey = "review_refresh_position";

    /// <summary>
    /// Refreshes prices and details first because that takes seconds, then the exact review counts one by one.
    /// </summary>
    /// <returns>A sentence describing the outcome.</returns>
    public async Task<string> RefreshAsync(Action<RefreshPhase, int, int> progress, CancellationToken ct)
    {
        var appIds = games.GetAppIds();
        if (appIds.Count == 0) return "The catalog is empty. Run the ingester first.";

        int removed = await RefreshDetailsAsync(appIds, progress, ct);
        games.SetState(PricesSyncedKey, DateTime.UtcNow.ToString("O", CultureInfo.InvariantCulture), DateTime.UtcNow);

        using var syncLock = SyncLock.TryAcquire(database);
        if (syncLock is null)
            return "Prices updated. Review counts were skipped because the ingester is running.";

        removed += await RefreshReviewsAsync(progress, ct);
        return removed == 0
            ? "Prices and reviews updated."
            : $"Prices and reviews updated. {removed} no longer qualified and {(removed == 1 ? "was" : "were")} removed.";
    }

    private async Task<int> RefreshDetailsAsync(
        IReadOnlyList<int> appIds, Action<RefreshPhase, int, int> progress, CancellationToken ct)
    {
        int done = 0, removed = 0;
        progress(RefreshPhase.Prices, done, appIds.Count);
        var tagNames = await steam.GetTagNamesAsync(ct);
        foreach (int[] batch in appIds.Chunk(steam.MaxBatchSize))
        {
            foreach (var item in await steam.GetItemsAsync(batch, ct))
            {
                ct.ThrowIfCancellationRequested();
                if (!item.IsGame || !item.IsWindows)
                {
                    if (games.Remove(item.AppId)) removed++;
                }
                else if (games.GetReviews(item.AppId) is { } reviews) // Null if a sweep has just dropped the game.
                {
                    games.Save(item.ToGame(reviews, tagNames), DateTime.UtcNow);
                }
            }

            progress(RefreshPhase.Prices, done += batch.Length, appIds.Count);
        }

        return removed;
    }

    /// <summary>Continues after the last game checked, so runs that are stopped early still get round to every game.</summary>
    private async Task<int> RefreshReviewsAsync(Action<RefreshPhase, int, int> progress, CancellationToken ct)
    {
        _ = int.TryParse(games.GetState(ReviewPositionKey), CultureInfo.InvariantCulture, out int last);
        int[] appIds = [.. games.GetAppIds().OrderBy(id => id <= last).ThenBy(id => id)];
        int removed = 0;
        progress(RefreshPhase.Reviews, 0, appIds.Length);
        for (int i = 0; i < appIds.Length; i++)
        {
            int appId = appIds[i];
            if (await steam.GetExactReviewsAsync(appId, ct) is { } reviews)
            {
                if (ReviewRules.Qualifies(reviews)) games.UpdateReviews(appId, reviews);
                else if (games.Remove(appId)) removed++;
            }

            games.SetState(ReviewPositionKey, appId.ToString(CultureInfo.InvariantCulture), DateTime.UtcNow);
            progress(RefreshPhase.Reviews, i + 1, appIds.Length);
        }

        return removed;
    }
}
