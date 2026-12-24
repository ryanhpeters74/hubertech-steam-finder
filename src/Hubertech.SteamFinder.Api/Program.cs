using System.Text.Json;
using System.Text.Json.Serialization;
using Hubertech.SteamFinder.Api;
using Hubertech.SteamFinder.Core;
using Hubertech.SteamFinder.Ingest;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://127.0.0.1:5190");
// Rejects other host names, so a website cannot reach this API by pointing its own domain at 127.0.0.1.
builder.Configuration["AllowedHosts"] = "127.0.0.1;localhost";
builder.Services.AddSingleton(new SteamFinderDatabase(
    builder.Configuration["DatabasePath"] ?? SteamFinderDatabase.DefaultPath));
builder.Services.AddSingleton<GameRepository>();
builder.Services.AddSingleton<GameSearch>();
builder.Services.AddSingleton<UserDataRepository>();
builder.Services.AddSingleton<ISteamCatalogClient>(services => new SteamCatalogClient(new SteamHttp(
    SteamHttp.CreateClient(), services.GetRequiredService<ILogger<SteamHttp>>(), TimeSpan.FromSeconds(5))));
builder.Services.AddSingleton<CatalogRefresher>();
builder.Services.AddSingleton<SyncService>();
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter<RefreshPhase>(JsonNamingPolicy.CamelCase)));

var app = builder.Build();
app.Services.GetRequiredService<SteamFinderDatabase>().EnsureCreated();

// The browser must revalidate index.html to pick up a new build; the files it names have hashed names.
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = context =>
    {
        if (context.File.Name == "index.html") context.Context.Response.Headers.CacheControl = "no-cache";
    },
});

app.MapGet("/api/health", (GameRepository games) => new { status = "ok", games = games.CountGames() });
app.MapGames();
app.MapPresets();
app.MapSync();

app.Run();
