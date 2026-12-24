namespace Hubertech.SteamFinder.Ingest;

/// <summary>Supplies candidate app IDs in pages, most popular first.</summary>
public interface IAppIdSource
{
    /// <exception cref="PageUnavailableException">The page is probably past the end of the list.</exception>
    Task<IReadOnlyList<int>> GetPageAsync(int page, CancellationToken ct);
}

public sealed class PageUnavailableException(string message) : SteamApiException(message);
