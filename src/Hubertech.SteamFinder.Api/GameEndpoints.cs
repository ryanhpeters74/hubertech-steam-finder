using Hubertech.SteamFinder.Core;

namespace Hubertech.SteamFinder.Api;

public static class GameEndpoints
{
    private const int MaxPageSize = 100;

    public static void MapGames(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/games/search", (
            [AsParameters] GameFilter filter, GameSearch games, string sort = "score", int page = 1, int pageSize = 24) =>
        {
            var errors = new Dictionary<string, string[]>();
            if (!GameSearch.Sorts.Contains(sort)) errors["sort"] = ["Use one of: " + string.Join(", ", GameSearch.Sorts)];
            if (page < 1) errors["page"] = ["Must be 1 or more."];
            if (pageSize is < 1 or > MaxPageSize) errors["pageSize"] = [$"Must be from 1 to {MaxPageSize}."];
            return errors.Count > 0
                ? Results.ValidationProblem(errors)
                : Results.Ok(games.Search(filter, sort, page, pageSize));
        });

        app.MapGet("/api/games/scatter", ([AsParameters] GameFilter filter, GameSearch games) => games.Scatter(filter));

        app.MapGet("/api/facets", ([AsParameters] GameFilter filter, GameSearch games) => games.GetFacets(filter));

        app.MapGet("/api/games/{appId:int}", (int appId, GameSearch games) =>
            games.GetDetails(appId) is { } game ? Results.Ok(game) : Results.NotFound());

        app.MapPatch("/api/games/{appId:int}/flags", (int appId, FlagsRequest flags, UserDataRepository user) =>
            user.SetFlags(appId, flags.IsOwned, flags.IsHidden, flags.IsShortlisted) is { } saved
                ? Results.Ok(saved)
                : Results.NotFound());
    }

    /// <summary>Flags left out of the request keep their value.</summary>
    private sealed record FlagsRequest(bool? IsOwned, bool? IsHidden, bool? IsShortlisted);
}
