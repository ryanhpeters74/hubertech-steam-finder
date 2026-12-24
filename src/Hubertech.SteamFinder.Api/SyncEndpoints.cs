namespace Hubertech.SteamFinder.Api;

public static class SyncEndpoints
{
    public static void MapSync(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/sync", (SyncService sync) => sync.Status);

        // PUT rather than POST: browsers do not let other websites send it here without permission.
        app.MapPut("/api/sync", (SyncService sync) =>
        {
            sync.Start();
            return Results.Accepted("/api/sync", sync.Status);
        });

        app.MapDelete("/api/sync", (SyncService sync) =>
        {
            sync.Stop();
            return sync.Status;
        });
    }
}
