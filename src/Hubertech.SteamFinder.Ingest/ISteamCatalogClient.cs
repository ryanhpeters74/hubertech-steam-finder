using Hubertech.SteamFinder.Core;

namespace Hubertech.SteamFinder.Ingest;

/// <summary>Everything the pipeline needs from Steam, so endpoints can be swapped in one place.</summary>
public interface ISteamCatalogClient
{
    int MaxBatchSize { get; }

    /// <summary>Returns only the apps the store currently serves; missing IDs are unavailable.</summary>
    Task<IReadOnlyList<CatalogItem>> GetItemsAsync(IReadOnlyList<int> appIds, CancellationToken ct);

    Task<IReadOnlyDictionary<int, string>> GetTagNamesAsync(CancellationToken ct);

    /// <summary>Exact counts across all purchase types, or null if Steam has none for the app.</summary>
    Task<ReviewCounts?> GetExactReviewsAsync(int appId, CancellationToken ct);
}

public sealed record CatalogItem(
    int AppId,
    string Name,
    bool IsGame,
    bool IsWindows,
    int ApproxReviewCount,
    int ApproxPercentPositive,
    DateOnly? ReleaseDate,
    int? PriceCents,
    int DiscountPct,
    string? ShortDescription,
    string? HeaderImage,
    string? TrailerUrl,
    IReadOnlyList<(int TagId, int Weight)> Tags)
{
    public Game ToGame(ReviewCounts reviews, IReadOnlyDictionary<int, string> tagNames) => new(
        AppId, Name, ReleaseDate, PriceCents, DiscountPct, reviews, ShortDescription, HeaderImage, TrailerUrl,
        [.. Tags.Where(t => tagNames.ContainsKey(t.TagId)).Select(t => new GameTag(t.TagId, tagNames[t.TagId], t.Weight))]);
}
