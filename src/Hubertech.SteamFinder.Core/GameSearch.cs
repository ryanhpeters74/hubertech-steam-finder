using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;

namespace Hubertech.SteamFinder.Core;

/// <summary>Read-only queries over the catalog. The SQL is constant; every filter is a parameter.</summary>
public sealed partial class GameSearch(SteamFinderDatabase database)
{
    public static readonly IReadOnlyList<string> Sorts =
        ["score", "rating", "reviews", "newest", "discount", "price", "name"];

    private const string Matching = """
         FROM Games g LEFT JOIN UserFlags f ON f.app_id = g.app_id
        WHERE ($match IS NULL OR g.app_id IN (SELECT rowid FROM GamesFts WHERE GamesFts MATCH $match))
          AND ($minRating IS NULL OR g.positive_pct >= $minRating)
          AND ($maxRating IS NULL OR g.positive_pct <= $maxRating)
          AND ($minReviews IS NULL OR g.total_reviews >= $minReviews)
          AND ($maxReviews IS NULL OR g.total_reviews <= $maxReviews)
          AND ($minPrice IS NULL OR g.price_cents >= $minPrice)
          AND ($maxPrice IS NULL OR g.price_cents <= $maxPrice)
          AND ($minYear IS NULL OR g.release_year >= $minYear)
          AND ($maxYear IS NULL OR g.release_year <= $maxYear)
          AND ($minDiscount IS NULL OR g.discount_pct >= $minDiscount)
          AND ($onSale IS NULL OR (g.discount_pct > 0) = $onSale)
          AND ($owned IS NULL OR COALESCE(f.is_owned, 0) = $owned)
          AND ($shortlisted IS NULL OR COALESCE(f.is_shortlisted, 0) = $shortlisted)
          AND ($includeHidden OR COALESCE(f.is_hidden, 0) = 0)
          AND ($includeCount = 0 OR $includeCount = (
                SELECT COUNT(*) FROM GameTags t
                WHERE t.app_id = g.app_id AND t.tag_id IN (SELECT value FROM json_each($include))))
          AND NOT EXISTS (
                SELECT 1 FROM GameTags t
                WHERE t.app_id = g.app_id AND t.tag_id IN (SELECT value FROM json_each($exclude)))
        """;

    private const string FlagColumns =
        "COALESCE(f.is_owned, 0), COALESCE(f.is_hidden, 0), COALESCE(f.is_shortlisted, 0)";

    public SearchResult Search(GameFilter filter, string sort, int page, int pageSize)
    {
        using var connection = database.Open();
        using var transaction = connection.BeginTransaction(deferred: true);
        using var count = Filtered(connection, "SELECT COUNT(*)" + Matching, filter);
        int total = Convert.ToInt32(count.ExecuteScalar());

        using var command = Filtered(connection, """
            SELECT g.app_id, g.name, g.release_year, g.price_cents, g.discount_pct, g.total_reviews,
                   g.positive_pct, g.wilson_score, g.header_image, g.trailer_url,
                   (SELECT json_group_array(tag_name) FROM (
                        SELECT tag_name FROM GameTags WHERE app_id = g.app_id ORDER BY weight DESC, tag_id LIMIT 5)),
            """ + " " + FlagColumns + Matching + """

            ORDER BY CASE $sort
                         WHEN 'score' THEN g.wilson_score
                         WHEN 'rating' THEN g.positive_pct
                         WHEN 'reviews' THEN g.total_reviews
                         WHEN 'newest' THEN g.release_date_iso
                         WHEN 'discount' THEN g.discount_pct
                     END DESC NULLS LAST,
                     CASE $sort WHEN 'price' THEN g.price_cents END NULLS LAST,
                     CASE $sort WHEN 'name' THEN g.name END COLLATE NOCASE,
                     g.wilson_score DESC, g.app_id
            LIMIT $take OFFSET $skip
            """, filter, ("$sort", sort), ("$take", pageSize), ("$skip", (page - 1L) * pageSize));

        return new SearchResult(total, page, pageSize, command.Query(r => new GameSummary(
            r.GetInt32(0), r.GetString(1), r.NullableInt(2), r.NullableInt(3), r.GetInt32(4), r.GetInt32(5),
            r.GetDouble(6), r.GetDouble(7), r.NullableString(8), r.NullableString(9),
            JsonSerializer.Deserialize<string[]>(r.GetString(10))!, Flags(r, 11))));
    }

    public IReadOnlyList<ScatterPoint> Scatter(GameFilter filter)
    {
        using var connection = database.Open();
        using var command = Filtered(connection,
            "SELECT g.app_id, g.name, g.total_reviews, g.positive_pct, g.price_cents, g.discount_pct" + Matching
            + " ORDER BY g.app_id", filter);
        return command.Query(r => new ScatterPoint(
            r.GetInt32(0), r.GetString(1), r.GetInt32(2), r.GetDouble(3), r.NullableInt(4), r.GetInt32(5)));
    }

    public Facets GetFacets(GameFilter filter)
    {
        using var connection = database.Open();
        using var transaction = connection.BeginTransaction(deferred: true);
        // Names are looked up after counting; reading one per GameTags row made this ten times slower.
        using var tags = Filtered(connection, """
            SELECT c.tag_id, (SELECT tag_name FROM GameTags WHERE tag_id = c.tag_id LIMIT 1), c.games
            FROM (SELECT tag_id, COUNT(*) AS games FROM GameTags WHERE app_id IN (SELECT g.app_id
            """ + Matching + ") GROUP BY tag_id) c ORDER BY c.games DESC, c.tag_id", filter);
        using var years = Filtered(connection,
            "SELECT g.release_year, COUNT(*)" + Matching
            + " AND g.release_year IS NOT NULL GROUP BY g.release_year ORDER BY g.release_year", filter);
        using var totals = Filtered(connection, """
            SELECT COUNT(*), COUNT(CASE WHEN g.discount_pct > 0 THEN 1 END),
                   MIN(g.price_cents), MAX(g.price_cents), MIN(g.total_reviews), MAX(g.total_reviews),
                   MIN(g.positive_pct), MAX(g.positive_pct)
            """ + Matching, filter);

        var tagFacets = tags.Query(r => new TagFacet(r.GetInt32(0), r.GetString(1), r.GetInt32(2)));
        var yearFacets = years.Query(r => new YearFacet(r.GetInt32(0), r.GetInt32(1)));
        return totals.Query(r => new Facets(
            r.GetInt32(0), r.GetInt32(1), r.NullableInt(2), r.NullableInt(3), r.NullableInt(4), r.NullableInt(5),
            r.IsDBNull(6) ? null : r.GetDouble(6), r.IsDBNull(7) ? null : r.GetDouble(7),
            tagFacets, yearFacets)).Single();
    }

    public GameDetails? GetDetails(int appId)
    {
        using var connection = database.Open();
        using var transaction = connection.BeginTransaction(deferred: true);
        using var tags = connection.Command(
            "SELECT tag_id, tag_name, weight FROM GameTags WHERE app_id = $id ORDER BY weight DESC, tag_id", ("$id", appId));
        using var prices = connection.Command(
            "SELECT date_utc, price_cents, discount_pct FROM PriceHistory WHERE app_id = $id ORDER BY date_utc", ("$id", appId));
        using var game = connection.Command("""
            SELECT g.app_id, g.name, g.release_date_iso, g.price_cents, g.discount_pct, g.total_reviews,
                   g.total_positive, g.positive_pct, g.wilson_score, g.short_description, g.header_image,
                   g.trailer_url, g.last_synced_utc,
            """ + " " + FlagColumns
            + " FROM Games g LEFT JOIN UserFlags f ON f.app_id = g.app_id WHERE g.app_id = $id", ("$id", appId));
        var tagRows = tags.Query(r => new GameTag(r.GetInt32(0), r.GetString(1), r.GetInt32(2)));
        var priceRows = prices.Query(r => new PricePoint(r.GetString(0), r.GetInt32(1), r.GetInt32(2)));
        return game.Query(r => new GameDetails(
            r.GetInt32(0), r.GetString(1), r.NullableString(2), r.NullableInt(3), r.GetInt32(4), r.GetInt32(5),
            r.GetInt32(6), r.GetDouble(7), r.GetDouble(8), r.NullableString(9), r.NullableString(10),
            r.NullableString(11), r.GetString(12), tagRows, priceRows, Flags(r, 13))).SingleOrDefault();
    }

    internal static GameFlags Flags(SqliteDataReader r, int first) =>
        new(r.GetBoolean(first), r.GetBoolean(first + 1), r.GetBoolean(first + 2));

    private static SqliteCommand Filtered(SqliteConnection connection, string sql, GameFilter filter,
        params (string Name, object? Value)[] extra)
    {
        int[] include = [.. (filter.IncludeTags ?? []).Distinct()];
        return connection.Command(sql, [
            ("$match", ToMatch(filter.Text)),
            ("$minRating", filter.MinRating), ("$maxRating", filter.MaxRating),
            ("$minReviews", filter.MinReviews), ("$maxReviews", filter.MaxReviews),
            ("$minPrice", filter.MinPriceCents), ("$maxPrice", filter.MaxPriceCents),
            ("$minYear", filter.MinYear), ("$maxYear", filter.MaxYear),
            ("$minDiscount", filter.MinDiscountPct),
            ("$onSale", filter.OnSale), ("$owned", filter.Owned), ("$shortlisted", filter.Shortlisted),
            ("$includeHidden", filter.IncludeHidden ?? false),
            ("$include", JsonSerializer.Serialize(include)), ("$includeCount", include.Length),
            ("$exclude", JsonSerializer.Serialize(filter.ExcludeTags ?? [])),
            .. extra]);
    }

    /// <summary>Turns free text into quoted prefix terms, so FTS5 operators in it have no effect.</summary>
    private static string? ToMatch(string? text)
    {
        var words = Word().Matches(text ?? "").Select(m => "\"" + m.Value + "\"*");
        string match = string.Join(' ', words);
        return match.Length > 0 ? match : null;
    }

    [GeneratedRegex(@"[\p{L}\p{N}\p{M}]+")]
    private static partial Regex Word();
}
