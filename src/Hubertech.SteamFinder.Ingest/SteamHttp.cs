using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;

namespace Hubertech.SteamFinder.Ingest;

/// <summary>Spaces out request starts by at least <paramref name="interval"/>. Not for concurrent use.</summary>
public sealed class Throttle(TimeSpan interval)
{
    private DateTime _nextUtc = DateTime.MinValue;

    public async Task WaitAsync(CancellationToken ct)
    {
        var delay = _nextUtc - DateTime.UtcNow;
        if (delay > TimeSpan.Zero) await Task.Delay(delay, ct);
        _nextUtc = DateTime.UtcNow + interval;
    }
}

/// <summary>Throttled JSON GET with exponential backoff. Use <see cref="CreateClient"/>.</summary>
public sealed class SteamHttp(HttpClient http, ILogger logger, TimeSpan initialBackoff)
{
    public const int DefaultAttempts = 7;
    private static readonly TimeSpan MaxBackoff = TimeSpan.FromMinutes(5);

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        NumberHandling = JsonNumberHandling.AllowReadingFromString,
    };

    /// <summary>A redirect means the endpoint moved; following it would yield an HTML page.</summary>
    public static HttpClient CreateClient() =>
        new(new SocketsHttpHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(60) };

    public async Task<T> GetAsync<T>(string url, Throttle throttle, CancellationToken ct, int maxAttempts = DefaultAttempts)
    {
        var uri = new Uri(url);
        string path = uri.Host + uri.AbsolutePath;

        for (int attempt = 1; ; attempt++)
        {
            await throttle.WaitAsync(ct);
            string problem;
            HttpStatusCode? status = null;
            TimeSpan? retryAfter = null;
            try
            {
                using var response = await http.GetAsync(url, ct);
                status = response.StatusCode;
                bool ok = response.StatusCode == HttpStatusCode.OK;
                if (ok && response.Content.Headers.ContentType?.MediaType == "application/json")
                {
                    await using var body = await response.Content.ReadAsStreamAsync(ct);
                    return await JsonSerializer.DeserializeAsync<T>(body, Json, ct)
                        ?? throw new SteamApiException($"{path} returned an empty JSON document.");
                }

                // SteamSpy reports an overloaded database as HTTP 200 with an HTML body.
                problem = ok ? "HTTP 200 without JSON" : $"HTTP {(int)response.StatusCode}";
                if (!ok && response.StatusCode != HttpStatusCode.TooManyRequests && (int)response.StatusCode < 500)
                    throw new SteamApiException($"{path} returned {problem}.");
                retryAfter = response.Headers.RetryAfter?.Delta;
            }
            catch (JsonException ex)
            {
                throw new SteamApiException($"{path} returned unexpected content: {ex.Message}");
            }
            catch (Exception ex) when (ex is HttpRequestException or IOException
                || (ex is OperationCanceledException && !ct.IsCancellationRequested))
            {
                problem = ex is OperationCanceledException ? "timeout" : "network error";
            }

            if (attempt == maxAttempts)
                throw new SteamApiException($"{path} still failing after {maxAttempts} attempt(s) ({problem}).", status);

            var backoff = initialBackoff * Math.Pow(2, attempt - 1);
            if (retryAfter > backoff) backoff = retryAfter.Value;
            if (backoff > MaxBackoff) backoff = MaxBackoff;
            logger.LogWarning("{Path}: {Problem}; retrying in {Seconds:0.#}s", path, problem, backoff.TotalSeconds);
            await Task.Delay(backoff, ct);
        }
    }
}

public class SteamApiException(string message, HttpStatusCode? status = null) : Exception(message)
{
    /// <summary>The last response's status, or null if there was none.</summary>
    public HttpStatusCode? Status => status;
}
