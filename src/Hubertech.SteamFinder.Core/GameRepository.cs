using System.Globalization;
using Microsoft.Data.Sqlite;

namespace Hubertech.SteamFinder.Core;

public sealed class GameRepository(SteamFinderDatabase database)
{
    public long CountGames()
    {
        using var connection = database.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT COUNT(*) FROM Games;";
        return (long)command.ExecuteScalar()!;
    }

    public void Save(Game game, DateTime utcNow)
    {
        using var connection = database.Open();
        using var transaction = connection.BeginTransaction();

        Execute(connection, transaction, """
            INSERT INTO Games (app_id, name, release_year, release_date_iso, price_cents, discount_pct,
                total_reviews, total_positive, positive_pct, wilson_score,
                short_description, header_image, trailer_url, last_synced_utc)
            VALUES ($id, $name, $year, $date, $price, $discount, $total, $positive, $pct, $wilson,
                $description, $header, $trailer, $now)
            ON CONFLICT (app_id) DO UPDATE SET
                name = excluded.name, release_year = excluded.release_year,
                release_date_iso = excluded.release_date_iso, price_cents = excluded.price_cents,
                discount_pct = excluded.discount_pct, total_reviews = excluded.total_reviews,
                total_positive = excluded.total_positive, positive_pct = excluded.positive_pct,
                wilson_score = excluded.wilson_score, short_description = excluded.short_description,
                header_image = excluded.header_image, trailer_url = excluded.trailer_url,
                last_synced_utc = excluded.last_synced_utc;
            """,
            ("$id", game.AppId), ("$name", game.Name),
            ("$year", game.ReleaseDate?.Year),
            ("$date", game.ReleaseDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
            ("$price", game.PriceCents), ("$discount", game.DiscountPct),
            ("$total", game.Reviews.Total), ("$positive", game.Reviews.Positive),
            ("$pct", game.Reviews.PositivePct), ("$wilson", ReviewRules.WilsonScore(game.Reviews)),
            ("$description", game.ShortDescription), ("$header", game.HeaderImage),
            ("$trailer", game.TrailerUrl), ("$now", Timestamp(utcNow)));

        DeleteTagsAndSearch(connection, transaction, game.AppId);
        foreach (var tag in game.Tags)
        {
            Execute(connection, transaction,
                "INSERT INTO GameTags (app_id, tag_id, tag_name, weight) VALUES ($id, $tag, $name, $weight);",
                ("$id", game.AppId), ("$tag", tag.TagId), ("$name", tag.Name), ("$weight", tag.Weight));
        }

        Execute(connection, transaction,
            "INSERT INTO GamesFts (rowid, app_id, name, short_description) VALUES ($id, $id, $name, $description);",
            ("$id", game.AppId), ("$name", game.Name), ("$description", game.ShortDescription));

        if (game.PriceCents is not null)
        {
            Execute(connection, transaction, """
                INSERT INTO PriceHistory (app_id, date_utc, price_cents, discount_pct)
                VALUES ($id, $date, $price, $discount)
                ON CONFLICT (app_id, date_utc) DO UPDATE SET
                    price_cents = excluded.price_cents, discount_pct = excluded.discount_pct;
                """,
                ("$id", game.AppId), ("$date", utcNow.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
                ("$price", game.PriceCents), ("$discount", game.DiscountPct));
        }

        transaction.Commit();
    }

    public IReadOnlyList<int> GetAppIds()
    {
        using var connection = database.Open();
        using var command = connection.Command("SELECT app_id FROM Games ORDER BY app_id;");
        return command.Query(r => r.GetInt32(0));
    }

    /// <summary>Returns null if the game is not in the catalog.</summary>
    public ReviewCounts? GetReviews(int appId)
    {
        using var connection = database.Open();
        using var command = connection.Command(
            "SELECT total_reviews, total_positive FROM Games WHERE app_id = $id;", ("$id", appId));
        return command.Query(r => new ReviewCounts(r.GetInt32(0), r.GetInt32(1))).SingleOrDefault();
    }

    public void UpdateReviews(int appId, ReviewCounts reviews)
    {
        using var connection = database.Open();
        Execute(connection, null, """
            UPDATE Games SET total_reviews = $total, total_positive = $positive,
                positive_pct = $pct, wilson_score = $wilson
            WHERE app_id = $id;
            """,
            ("$id", appId), ("$total", reviews.Total), ("$positive", reviews.Positive),
            ("$pct", reviews.PositivePct), ("$wilson", ReviewRules.WilsonScore(reviews)));
    }

    /// <summary>Drops a game that stopped qualifying. User flags and price history are kept.</summary>
    public bool Remove(int appId)
    {
        using var connection = database.Open();
        using var transaction = connection.BeginTransaction();
        DeleteTagsAndSearch(connection, transaction, appId);
        int removed = Execute(connection, transaction, "DELETE FROM Games WHERE app_id = $id;", ("$id", appId));
        transaction.Commit();
        return removed > 0;
    }

    public string? GetState(string key)
    {
        using var connection = database.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT value FROM SyncState WHERE key = $key;";
        command.Parameters.AddWithValue("$key", key);
        return command.ExecuteScalar() as string;
    }

    public void SetState(string key, string value, DateTime utcNow)
    {
        using var connection = database.Open();
        Execute(connection, null, """
            INSERT INTO SyncState (key, value, updated_utc) VALUES ($key, $value, $now)
            ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_utc = excluded.updated_utc;
            """, ("$key", key), ("$value", value), ("$now", Timestamp(utcNow)));
    }

    private static void DeleteTagsAndSearch(SqliteConnection connection, SqliteTransaction transaction, int appId)
    {
        Execute(connection, transaction, "DELETE FROM GameTags WHERE app_id = $id;", ("$id", appId));
        Execute(connection, transaction, "DELETE FROM GamesFts WHERE rowid = $id;", ("$id", appId));
    }

    private static string Timestamp(DateTime utc) => utc.ToString("O", CultureInfo.InvariantCulture);

    private static int Execute(SqliteConnection connection, SqliteTransaction? transaction, string sql,
        params (string Name, object? Value)[] parameters)
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = sql;
        foreach (var (name, value) in parameters)
            command.Parameters.AddWithValue(name, value ?? DBNull.Value);
        return command.ExecuteNonQuery();
    }
}
