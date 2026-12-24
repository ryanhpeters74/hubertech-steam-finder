using System.Text.Json;
using Hubertech.SteamFinder.Core;

namespace Hubertech.SteamFinder.Ingest;

public sealed class SteamCatalogClient(SteamHttp http) : ISteamCatalogClient
{
    private const string Api = "https://api.steampowered.com";
    private const string Store = "https://store.steampowered.com";
    private const string AssetBase = "https://shared.akamai.steamstatic.com/store_item_assets/";
    private const string TrailerBase = "https://video.akamai.steamstatic.com/store_trailers/";

    private readonly Throttle _apiThrottle = new(TimeSpan.FromSeconds(1.5));
    private readonly Throttle _storeThrottle = new(TimeSpan.FromSeconds(1.2));

    public int MaxBatchSize => 200;

    public async Task<IReadOnlyList<CatalogItem>> GetItemsAsync(IReadOnlyList<int> appIds, CancellationToken ct)
    {
        ArgumentOutOfRangeException.ThrowIfGreaterThan(appIds.Count, MaxBatchSize);
        string input = JsonSerializer.Serialize(new
        {
            ids = appIds.Select(appid => new { appid }),
            context = new { language = "english", country_code = "US" },
            data_request = new
            {
                include_reviews = true,
                include_trailers = true,
                include_platforms = true,
                include_release = true,
                include_basic_info = true,
                include_assets = true,
                include_tag_count = 20,
            },
        });

        var result = await http.GetAsync<Envelope<StoreItems>>(
            $"{Api}/IStoreBrowseService/GetItems/v1/?input_json={Uri.EscapeDataString(input)}", _apiThrottle, ct);
        var items = result.Response?.Items
            ?? throw new SteamApiException("GetItems returned no store_items; its format may have changed.");
        return [.. items.Where(i => i.Success == 1).Select(Map)];
    }

    public async Task<IReadOnlyDictionary<int, string>> GetTagNamesAsync(CancellationToken ct)
    {
        var result = await http.GetAsync<Envelope<TagList>>(
            $"{Api}/IStoreService/GetTagList/v1/?language=english", _apiThrottle, ct);
        if (result.Response?.Tags is not { Count: > 0 } tags)
            throw new SteamApiException("GetTagList returned no tags; its format may have changed.");
        return tags.ToDictionary(t => t.Tagid, t => t.Name);
    }

    public async Task<ReviewCounts?> GetExactReviewsAsync(int appId, CancellationToken ct)
    {
        var result = await http.GetAsync<ReviewResponse>(
            $"{Store}/ajaxappreviews/{appId}?json=1&language=all&purchase_type=all&num_per_page=0", _storeThrottle, ct);
        return result is { Success: 1, QuerySummary: { } s } ? new ReviewCounts(s.TotalReviews, s.TotalPositive) : null;
    }

    private static CatalogItem Map(StoreItem item)
    {
        var reviews = item.Reviews?.SummaryFiltered;
        var offer = item.BestPurchaseOption;
        var clips = item.Trailers?.Highlights?.FirstOrDefault(t => t.Microtrailer is { Count: > 0 })?.Microtrailer;
        var clip = clips?.FirstOrDefault(c => c.Type == "video/webm") ?? clips?.FirstOrDefault();

        return new CatalogItem(
            item.Appid,
            item.Name ?? "",
            IsGame: item.Type == 0,
            IsWindows: item.Platforms?.Windows ?? false,
            reviews?.ReviewCount ?? 0,
            reviews?.PercentPositive ?? 0,
            item.Release?.SteamReleaseDate is > 0 and var unix
                ? DateOnly.FromDateTime(DateTimeOffset.FromUnixTimeSeconds(unix).UtcDateTime)
                : null,
            item.IsFree ? 0 : offer?.FinalPriceInCents,
            item.IsFree ? 0 : offer?.DiscountPct ?? 0,
            item.BasicInfo?.ShortDescription,
            item.Assets is { AssetUrlFormat: { } format, Header: { } header }
                ? AssetBase + format.Replace("${FILENAME}", header)
                : null,
            clip is null ? null : TrailerBase + clip.Filename,
            [.. (item.Tags ?? []).Select(t => (t.Tagid, t.Weight))]);
    }

    // Wire format; property names map to snake_case.
    private sealed record Envelope<T>(T? Response);
    private sealed record TagList(List<TagEntry>? Tags);
    private sealed record TagEntry(int Tagid, string Name);
    private sealed record ReviewResponse(int Success, ReviewSummary? QuerySummary);
    private sealed record ReviewSummary(int TotalPositive, int TotalReviews);
    private sealed record StoreItems([property: System.Text.Json.Serialization.JsonPropertyName("store_items")] List<StoreItem>? Items);
    private sealed record StoreItem(
        int Appid, int Success, string? Name, int Type, bool IsFree, ItemReviews? Reviews, ItemInfo? BasicInfo,
        List<ItemTag>? Tags, ItemAssets? Assets, ItemRelease? Release, ItemPlatforms? Platforms,
        ItemOffer? BestPurchaseOption, ItemTrailers? Trailers);
    private sealed record ItemReviews(ItemReviewSummary? SummaryFiltered);
    private sealed record ItemReviewSummary(int ReviewCount, int PercentPositive);
    private sealed record ItemInfo(string? ShortDescription);
    private sealed record ItemTag(int Tagid, int Weight);
    private sealed record ItemAssets(string? AssetUrlFormat, string? Header);
    private sealed record ItemRelease(long? SteamReleaseDate);
    private sealed record ItemPlatforms(bool Windows);
    private sealed record ItemOffer(int? FinalPriceInCents, int DiscountPct);
    private sealed record ItemTrailers(List<ItemTrailer>? Highlights);
    private sealed record ItemTrailer(List<ItemClip>? Microtrailer);
    private sealed record ItemClip(string Filename, string Type);
}
