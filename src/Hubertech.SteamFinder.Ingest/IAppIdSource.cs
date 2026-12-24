namespace Hubertech.SteamFinder.Ingest;

/// <summary>Supplies candidate app IDs in pages, most popular first.</summary>
public interface IAppIdSource
{
    Task<IReadOnlyList<int>> GetPageAsync(int page, CancellationToken ct);
}
