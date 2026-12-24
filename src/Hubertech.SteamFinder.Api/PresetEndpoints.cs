using System.Text.Json;
using Hubertech.SteamFinder.Core;

namespace Hubertech.SteamFinder.Api;

public static class PresetEndpoints
{
    public static void MapPresets(this IEndpointRouteBuilder app)
    {
        var presets = app.MapGroup("/api/presets");

        presets.MapGet("/", (UserDataRepository user) => user.GetPresets().Select(ToResponse));

        presets.MapPost("/", (PresetRequest request, UserDataRepository user) =>
        {
            if (Validate(request) is { } invalid) return invalid;
            return user.AddPreset(request.Name!.Trim(), request.Payload.GetRawText()) is { } preset
                ? Results.Created($"/api/presets/{preset.Id}", ToResponse(preset))
                : NameTaken();
        });

        presets.MapPut("/{id:long}", (long id, PresetRequest request, UserDataRepository user) =>
        {
            if (Validate(request) is { } invalid) return invalid;
            string name = request.Name!.Trim();
            return user.UpdatePreset(id, name, request.Payload.GetRawText()) switch
            {
                PresetUpdate.Saved => Results.Ok(new PresetResponse(id, name, request.Payload)),
                PresetUpdate.NameTaken => NameTaken(),
                _ => Results.NotFound(),
            };
        });

        presets.MapDelete("/{id:long}", (long id, UserDataRepository user) =>
            user.DeletePreset(id) ? Results.NoContent() : Results.NotFound());
    }

    private static IResult? Validate(PresetRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(request.Name)) errors["name"] = ["Required."];
        if (request.Payload.ValueKind != JsonValueKind.Object) errors["payload"] = ["Must be a JSON object."];
        return errors.Count > 0 ? Results.ValidationProblem(errors) : null;
    }

    private static IResult NameTaken() =>
        Results.Problem("A preset with this name already exists.", statusCode: StatusCodes.Status409Conflict);

    private static PresetResponse ToResponse(FilterPreset preset) =>
        new(preset.Id, preset.Name, JsonSerializer.Deserialize<JsonElement>(preset.PayloadJson));

    private sealed record PresetRequest(string? Name, JsonElement Payload);
    private sealed record PresetResponse(long Id, string Name, JsonElement Payload);
}
