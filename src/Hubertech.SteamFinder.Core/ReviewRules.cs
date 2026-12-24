namespace Hubertech.SteamFinder.Core;

public static class ReviewRules
{
    /// <summary>
    /// Loose pass over GetItems data: its percentage is rounded, and paid games count Steam purchases only.
    /// </summary>
    public static bool PassesFirstPass(int reviewCount, int percentPositive) =>
        reviewCount >= 100 && percentPositive >= 64;

    public static bool Qualifies(ReviewCounts reviews) =>
        reviews.Total >= 250 && reviews.PositivePct >= 65.0;

    /// <summary>Lower bound of the 95% Wilson score interval, from 0 to 1.</summary>
    public static double WilsonScore(ReviewCounts reviews)
    {
        if (reviews.Total == 0) return 0;
        const double z = 1.96;
        double n = reviews.Total;
        double p = reviews.Positive / n;
        double margin = z * Math.Sqrt((p * (1 - p) + z * z / (4 * n)) / n);
        return (p + z * z / (2 * n) - margin) / (1 + z * z / n);
    }
}
