using System.Net;
using System.Text.Json;

namespace Hubertech.SteamFinder.Ingest;

/// <summary>Lists app IDs from SteamSpy: 1,000 per page ordered by owners, one request per minute, no key.</summary>
public sealed class SteamSpyClient(SteamHttp http, int maxAttempts) : IAppIdSource
{
    private readonly Throttle _throttle = new(TimeSpan.FromSeconds(60));

    public async Task<IReadOnlyList<int>> GetPageAsync(int page, CancellationToken ct)
    {
        JsonElement result;
        try
        {
            result = await http.GetAsync<JsonElement>(
                $"https://steamspy.com/api.php?request=all&page={page}", _throttle, ct, maxAttempts);
        }
        catch (SteamApiException ex) when (ex.Status == HttpStatusCode.InternalServerError)
        {
            // What SteamSpy answers past its last page. When merely overloaded it sends HTTP 200 instead.
            throw new PageUnavailableException(ex.Message);
        }

        if (result.ValueKind != JsonValueKind.Object)
            throw new SteamApiException("SteamSpy did not return an object of games; its format may have changed.");

        // Enumerating the document keeps SteamSpy's popularity order.
        int[] appIds = [.. result.EnumerateObject()
            .Select(p => int.TryParse(p.Name, out int id) ? id : 0).Where(id => id > 0)];
        return appIds.Length > 0
            ? appIds
            : throw new PageUnavailableException($"SteamSpy page {page} lists no games.");
    }
}
