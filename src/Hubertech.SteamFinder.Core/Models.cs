namespace Hubertech.SteamFinder.Core;

public sealed record GameTag(int TagId, string Name, int Weight);

public sealed record ReviewCounts(int Total, int Positive)
{
    public double PositivePct => Total == 0 ? 0 : Positive * 100.0 / Total;
}

public sealed record Game(
    int AppId,
    string Name,
    DateOnly? ReleaseDate,
    int? PriceCents,
    int DiscountPct,
    ReviewCounts Reviews,
    string? ShortDescription,
    string? HeaderImage,
    string? TrailerUrl,
    IReadOnlyList<GameTag> Tags);
