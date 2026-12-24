using Hubertech.SteamFinder.Core;
using Hubertech.SteamFinder.Ingest;
using Microsoft.Extensions.Logging;

if (args.Contains("--help"))
{
    Console.WriteLine(IngestOptions.Usage);
    return 0;
}

IngestOptions options;
try
{
    options = IngestOptions.Parse(args);
}
catch (ArgumentException ex)
{
    Console.Error.WriteLine($"{ex.Message}\n\n{IngestOptions.Usage}");
    return 2;
}

using var cancel = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) =>
{
    e.Cancel = true;
    cancel.Cancel();
};

using var logging = LoggerFactory.Create(b => b.AddSimpleConsole(o =>
{
    o.SingleLine = true;
    o.TimestampFormat = "HH:mm:ss ";
}));
var logger = logging.CreateLogger("Ingest");

var database = new SteamFinderDatabase(options.DatabasePath ?? SteamFinderDatabase.DefaultPath);
database.EnsureCreated();
logger.LogInformation("Database: {Path}", database.Path);

// A redirect means the endpoint moved; following it would yield an HTML page.
using var http = new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(60) };
var client = new SteamHttp(http, logger, TimeSpan.FromSeconds(5));
// A full sweep skips a failing page and returns later: Cloudflare caches SteamSpy's error pages, so quick retries are futile.
var steamSpy = new SteamSpyClient(client, options.All ? 1 : SteamHttp.DefaultAttempts);
var pipeline = new IngestPipeline(steamSpy, new SteamCatalogClient(client), new GameRepository(database), logger);

try
{
    if (options.AppIds.Count > 0)
        await pipeline.SyncAppsAsync(options.AppIds, cancel.Token);
    else if (options.All)
        await pipeline.SyncWholeCatalogAsync(options.Limit, options.Restart, TimeSpan.FromMinutes(30), cancel.Token);
    else
        await pipeline.SyncCatalogAsync(options.SteamSpyPages, options.Limit, options.Restart, cancel.Token);
    return 0;
}
catch (OperationCanceledException) when (cancel.IsCancellationRequested)
{
    logger.LogWarning("Stopped. Run again to continue.");
    return 130;
}
catch (SteamApiException ex)
{
    logger.LogError("{Message} Progress is saved; run again to continue.", ex.Message);
    return 1;
}
