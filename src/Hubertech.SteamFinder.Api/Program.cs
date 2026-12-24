using Hubertech.SteamFinder.Core;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://127.0.0.1:5190");
builder.Services.AddSingleton(new SteamFinderDatabase(SteamFinderDatabase.DefaultPath));
builder.Services.AddSingleton<GameRepository>();

var app = builder.Build();
app.Services.GetRequiredService<SteamFinderDatabase>().EnsureCreated();

app.MapGet("/api/health", (GameRepository games) => new { status = "ok", games = games.CountGames() });

app.Run();
