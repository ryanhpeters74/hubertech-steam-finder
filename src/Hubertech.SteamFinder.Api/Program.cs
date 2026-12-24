using Hubertech.SteamFinder.Api;
using Hubertech.SteamFinder.Core;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://127.0.0.1:5190");
// Rejects other host names, so a website cannot reach this API by pointing its own domain at 127.0.0.1.
builder.Configuration["AllowedHosts"] = "127.0.0.1;localhost";
builder.Services.AddSingleton(new SteamFinderDatabase(
    builder.Configuration["DatabasePath"] ?? SteamFinderDatabase.DefaultPath));
builder.Services.AddSingleton<GameRepository>();
builder.Services.AddSingleton<GameSearch>();
builder.Services.AddSingleton<UserDataRepository>();

var app = builder.Build();
app.Services.GetRequiredService<SteamFinderDatabase>().EnsureCreated();

app.MapGet("/api/health", (GameRepository games) => new { status = "ok", games = games.CountGames() });
app.MapGames();
app.MapPresets();

app.Run();
