using Hubertech.SteamFinder.Core;
using Hubertech.SteamFinder.Ingest;

namespace Hubertech.SteamFinder.Api;

public sealed record SyncStatus(
    bool Running, RefreshPhase? Phase, int Done, int Total, string? Message, bool Failed, string? PricesSyncedUtc);

/// <summary>Runs at most one catalog refresh at a time, in the background.</summary>
public sealed class SyncService(
    CatalogRefresher refresher, GameRepository games, IHostApplicationLifetime lifetime, ILogger<SyncService> logger)
{
    private readonly Lock _gate = new();
    private CancellationTokenSource? _cancel;
    private SyncStatus _status = new(false, null, 0, 0, null, false, null);

    public SyncStatus Status
    {
        get { lock (_gate) return _status with { PricesSyncedUtc = games.GetState(CatalogRefresher.PricesSyncedKey) }; }
    }

    /// <summary>Does nothing if a refresh is already running.</summary>
    public void Start()
    {
        lock (_gate)
        {
            if (_status.Running) return;
            _cancel = CancellationTokenSource.CreateLinkedTokenSource(lifetime.ApplicationStopping);
            _status = new SyncStatus(true, RefreshPhase.Prices, 0, 0, null, false, null);
            var cancel = _cancel;
            _ = Task.Run(() => RunAsync(cancel));
        }
    }

    public void Stop()
    {
        lock (_gate) _cancel?.Cancel();
    }

    private async Task RunAsync(CancellationTokenSource cancel)
    {
        string message;
        bool failed = false;
        try
        {
            message = await refresher.RefreshAsync((phase, done, total) =>
            {
                lock (_gate) _status = _status with { Phase = phase, Done = done, Total = total };
            }, cancel.Token);
        }
        catch (OperationCanceledException) when (cancel.IsCancellationRequested)
        {
            message = "Stopped. Everything updated so far is saved.";
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Catalog refresh failed");
            failed = true;
            message = ex is SteamApiException
                ? "Steam is not responding properly. Try again later."
                : "The sync failed. See the SteamFinder console window for details.";
        }

        lock (_gate)
        {
            _status = _status with { Running = false, Phase = null, Message = message, Failed = failed };
            _cancel = null;
            cancel.Dispose();
        }
    }
}
