using Microsoft.Data.Sqlite;

namespace Hubertech.SteamFinder.Core;

public sealed class SteamFinderDatabase(string path)
{
    private const string Schema = """
        CREATE TABLE IF NOT EXISTS Games (
            app_id INTEGER PRIMARY KEY,
            name TEXT,
            release_year INTEGER,
            release_date_iso TEXT,
            price_cents INTEGER,
            discount_pct INTEGER,
            total_reviews INTEGER,
            total_positive INTEGER,
            positive_pct REAL,
            wilson_score REAL,
            short_description TEXT,
            header_image TEXT,
            trailer_url TEXT,
            last_synced_utc TEXT
        );
        CREATE TABLE IF NOT EXISTS GameTags (
            app_id INTEGER,
            tag_id INTEGER,
            tag_name TEXT,
            weight INTEGER,
            PRIMARY KEY (app_id, tag_id)
        );
        CREATE TABLE IF NOT EXISTS PriceHistory (
            app_id INTEGER,
            date_utc TEXT,
            price_cents INTEGER,
            discount_pct INTEGER,
            PRIMARY KEY (app_id, date_utc)
        );
        CREATE TABLE IF NOT EXISTS UserFlags (
            app_id INTEGER PRIMARY KEY,
            is_owned INTEGER DEFAULT 0,
            is_hidden INTEGER DEFAULT 0,
            is_shortlisted INTEGER DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS FilterPresets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE,
            payload_json TEXT
        );
        CREATE TABLE IF NOT EXISTS SyncState (
            key TEXT PRIMARY KEY,
            value TEXT,
            updated_utc TEXT
        );
        CREATE VIRTUAL TABLE IF NOT EXISTS GamesFts USING fts5(app_id UNINDEXED, name, short_description);

        CREATE INDEX IF NOT EXISTS IX_Games_TotalReviews ON Games (total_reviews);
        CREATE INDEX IF NOT EXISTS IX_Games_WilsonScore ON Games (wilson_score);
        CREATE INDEX IF NOT EXISTS IX_GameTags_TagId ON GameTags (tag_id, app_id);
        """;

    public static string DefaultPath => System.IO.Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Hubertech", "SteamFinder", "steamfinder.db");

    public string Path { get; } = System.IO.Path.GetFullPath(path);

    public SqliteConnection Open()
    {
        var connection = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = Path }.ToString());
        connection.Open();
        return connection;
    }

    /// <summary>Safe to run on every start. WAL mode persists in the database file.</summary>
    public void EnsureCreated()
    {
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(Path)!);
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "PRAGMA journal_mode = WAL;";
        command.ExecuteNonQuery();
        command.CommandText = Schema;
        command.ExecuteNonQuery();
    }
}
