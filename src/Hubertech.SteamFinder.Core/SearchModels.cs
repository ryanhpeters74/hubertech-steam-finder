namespace Hubertech.SteamFinder.Core;

/// <summary>Every condition is optional and all of them must hold. Hidden games are left out unless asked for.</summary>
public sealed record GameFilter(
    string? Text = null,
    int[]? IncludeTags = null,
    int[]? ExcludeTags = null,
    double? MinRating = null,
    double? MaxRating = null,
    int? MinReviews = null,
    int? MaxReviews = null,
    int? MinPriceCents = null,
    int? MaxPriceCents = null,
    int? MinYear = null,
    int? MaxYear = null,
    int? MinDiscountPct = null,
    bool? OnSale = null,
    bool? Owned = null,
    bool? Shortlisted = null,
    bool? IncludeHidden = null);

public sealed record GameFlags(bool IsOwned, bool IsHidden, bool IsShortlisted);

public sealed record GameSummary(
    int AppId,
    string Name,
    int? ReleaseYear,
    int? PriceCents,
    int DiscountPct,
    int TotalReviews,
    double PositivePct,
    double WilsonScore,
    string? HeaderImage,
    string? TrailerUrl,
    IReadOnlyList<string> TopTags,
    GameFlags Flags);

public sealed record SearchResult(int Total, int Page, int PageSize, IReadOnlyList<GameSummary> Items);

public sealed record ScatterPoint(int AppId, string Name, int TotalReviews, double PositivePct, int? PriceCents, int DiscountPct);

public sealed record TagFacet(int TagId, string Name, int Count);
public sealed record YearFacet(int Year, int Count);

/// <summary>Counts and ranges for the games matching a filter; ranges are null when nothing matches.</summary>
public sealed record Facets(
    int Total,
    int OnSale,
    int? MinPriceCents,
    int? MaxPriceCents,
    int? MinReviews,
    int? MaxReviews,
    double? MinRating,
    double? MaxRating,
    IReadOnlyList<TagFacet> Tags,
    IReadOnlyList<YearFacet> Years);

public sealed record PricePoint(string DateUtc, int PriceCents, int DiscountPct);

public sealed record GameDetails(
    int AppId,
    string Name,
    string? ReleaseDate,
    int? PriceCents,
    int DiscountPct,
    int TotalReviews,
    int TotalPositive,
    double PositivePct,
    double WilsonScore,
    string? ShortDescription,
    string? HeaderImage,
    string? TrailerUrl,
    string LastSyncedUtc,
    IReadOnlyList<GameTag> Tags,
    IReadOnlyList<PricePoint> PriceHistory,
    GameFlags Flags);
