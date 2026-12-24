using Microsoft.Data.Sqlite;

namespace Hubertech.SteamFinder.Core;

public sealed record FilterPreset(long Id, string Name, string PayloadJson);

/// <summary>The user's own data: flags on games and saved filters.</summary>
public sealed class UserDataRepository(SteamFinderDatabase database)
{
    private const int SqliteConstraint = 19;

    /// <summary>Changes only the flags that are given. Returns null if the game is not in the catalog.</summary>
    public GameFlags? SetFlags(int appId, bool? owned, bool? hidden, bool? shortlisted)
    {
        using var connection = database.Open();
        using var command = connection.Command("""
            INSERT INTO UserFlags (app_id, is_owned, is_hidden, is_shortlisted)
            SELECT app_id, COALESCE($owned, 0), COALESCE($hidden, 0), COALESCE($shortlisted, 0)
            FROM Games WHERE app_id = $id
            ON CONFLICT (app_id) DO UPDATE SET
                is_owned = COALESCE($owned, is_owned),
                is_hidden = COALESCE($hidden, is_hidden),
                is_shortlisted = COALESCE($shortlisted, is_shortlisted)
            RETURNING is_owned, is_hidden, is_shortlisted;
            """, ("$id", appId), ("$owned", owned), ("$hidden", hidden), ("$shortlisted", shortlisted));
        return command.Query(r => GameSearch.Flags(r, 0)).SingleOrDefault();
    }

    public IReadOnlyList<FilterPreset> GetPresets()
    {
        using var connection = database.Open();
        using var command = connection.Command(
            "SELECT id, name, payload_json FROM FilterPresets ORDER BY name COLLATE NOCASE;");
        return command.Query(r => new FilterPreset(r.GetInt64(0), r.GetString(1), r.GetString(2)));
    }

    /// <summary>Returns null if the name is taken.</summary>
    public FilterPreset? AddPreset(string name, string payloadJson)
    {
        using var connection = database.Open();
        using var command = connection.Command(
            "INSERT INTO FilterPresets (name, payload_json) VALUES ($name, $payload) RETURNING id;",
            ("$name", name), ("$payload", payloadJson));
        try
        {
            return new FilterPreset((long)command.ExecuteScalar()!, name, payloadJson);
        }
        catch (SqliteException ex) when (ex.SqliteErrorCode == SqliteConstraint)
        {
            return null;
        }
    }

    public PresetUpdate UpdatePreset(long id, string name, string payloadJson)
    {
        using var connection = database.Open();
        using var command = connection.Command(
            "UPDATE FilterPresets SET name = $name, payload_json = $payload WHERE id = $id;",
            ("$id", id), ("$name", name), ("$payload", payloadJson));
        try
        {
            return command.ExecuteNonQuery() > 0 ? PresetUpdate.Saved : PresetUpdate.NotFound;
        }
        catch (SqliteException ex) when (ex.SqliteErrorCode == SqliteConstraint)
        {
            return PresetUpdate.NameTaken;
        }
    }

    public bool DeletePreset(long id)
    {
        using var connection = database.Open();
        using var command = connection.Command("DELETE FROM FilterPresets WHERE id = $id;", ("$id", id));
        return command.ExecuteNonQuery() > 0;
    }
}

public enum PresetUpdate { Saved, NotFound, NameTaken }
