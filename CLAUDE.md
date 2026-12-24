# CLAUDE.md — Hubertech.SteamFinder

## Project Overview
Local-first Windows desktop web application under the Hubertech brand for exploring, filtering, and visualizing Steam games. Replaces standard checkbox-heavy store filters with an interactive three-zone dark cockpit UI: radial arc dials for rating and review volume, drag-and-drop Include/Exclude tag buckets, an Apache ECharts brush-to-filter 2D scatter plot, and a hover-trailer card grid.

## Locked Stack & Architecture
- **Runtime:** `.NET 10` (`net10.0`, LTS). `global.json` pins SDK `10.0.100` with `rollForward: latestFeature`, so newer major SDKs are ignored.
- **Backend API:** ASP.NET Core 10 Minimal API (`src/Hubertech.SteamFinder.Api`) bound to `http://127.0.0.1:5190`. Serves both `/api/*` and the built Angular SPA from `wwwroot`.
- **Ingester:** .NET 10 Console/Worker (`src/Hubertech.SteamFinder.Ingest`). Resumable sync pipeline with strict rate limiting and exponential backoff on HTTP `429`.
- **Database:** Single SQLite file at `%LOCALAPPDATA%\Hubertech\SteamFinder\steamfinder.db` (`WAL` mode enabled, `FTS5` enabled for `name` + `short_description`).
- **Frontend:** Angular (latest stable standalone components, Signals, `@angular/cdk/drag-drop`, `echarts` / Apache ECharts).
- **Secrets:** None. No Steam Web API key is used anywhere.
- **Launch Script:** `run-steamfinder.ps1` (compatible with PowerShell 5.1).

## Ingestion Rules & External APIs
1. **Enumerate Apps (SteamSpy, no key):** `https://steamspy.com/api.php?request=all&page=<n>`
   - Pages start at 0 and hold 1,000 games each, ordered by owners. Throttle to 1 request per 60s.
   - `--steamspy-pages <N>` sweeps the top N pages (default `1`). The current page's IDs are saved in `SyncState` so a resumed run does not request it again.
   - `--all` sweeps every page. A failing page is skipped, saved in `SyncState` and retried in the next round (30 minutes apart). The sweep ends when nothing is left to retry and three rounds in a row find three missing pages at the end.
   - An overloaded SteamSpy answers HTTP 200 with an HTML error, which Cloudflare then caches per page (`max-age` 24h), so quick retries are futile while other pages may work. A page past the end returns HTTP 500.
2. **Primary Catalog Data (Unauthenticated, batched):** `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json={...}`
   - **200 App IDs per request** (400 fails). Always accessed through `ISteamCatalogClient` so the endpoint can be swapped.
   - Supplies name, price, platforms, release date, description, header image, tags, trailers and approximate reviews.
   - Check each item's `success == 1`; unavailable apps return HTTP 200 with `success: 15`. Drop if `type != 0` (not a game) or `platforms.windows != true`.
   - `is_free == true` means `price_cents = 0`, `discount_pct = 0`. A paid game with no `best_purchase_option` has a `NULL` price.
   - `Games.trailer_url` = first highlight's `microtrailer` (WebM, else MP4) under `https://video.akamai.steamstatic.com/store_trailers/`.
   - **Loose first pass:** `review_count >= 100` AND `percent_positive >= 64` (the percentage is a rounded integer, and 100 leaves room for games mostly sold as keys elsewhere).
3. **Exact Review Counts (first-pass games only):** `https://store.steampowered.com/ajaxappreviews/{appid}?json=1&language=all&purchase_type=all&num_per_page=0`
   - Keep **only** games where `total_reviews >= 250` AND `(total_positive * 100.0 / total_reviews) >= 65.0`; compute `wilson_score` from these counts.
   - Throttle ~1 request per 1.2s; exponential backoff on HTTP `429`.
   - **purchase_type discrepancy:** `GetItems` counts Steam purchases only for paid games, but all purchases when `counts_all_purchases` is true (free games). Omitting `purchase_type` here also means Steam purchases only, so always pass `all`.
4. **Tag Names:** `https://api.steampowered.com/IStoreService/GetTagList/v1/?language=english` maps the tag IDs from `GetItems` to names. SteamSpy supplies app IDs only.
   - Do not use `store.steampowered.com/appreviews/{appid}` (redirects to the homepage) or `appdetails` movies (DASH/HLS only).
5. **Owned Games:** Marked by hand through `UserFlags`; there is no account sync because it would need an API key.
6. **Refresh from the site:** "Sync now" (`PUT`/`DELETE`/`GET /api/sync`) runs `CatalogRefresher` inside the API for games already in the catalog. It never contacts SteamSpy.
   - Prices and details come first (batched, seconds), then exact review counts one by one, continuing after the last game checked.
   - `SyncLock` (`steamfinder.db.lock`) lets only one process request exact review counts. While the ingester runs, the site updates prices only.

## SQLite Schema (Idempotent Creation)
- `Games`: `app_id INTEGER PRIMARY KEY`, `name TEXT`, `release_year INTEGER`, `release_date_iso TEXT`, `price_cents INTEGER`, `discount_pct INTEGER`, `total_reviews INTEGER`, `total_positive INTEGER`, `positive_pct REAL`, `wilson_score REAL`, `short_description TEXT`, `header_image TEXT`, `trailer_url TEXT`, `last_synced_utc TEXT`
- `GameTags`: `app_id INTEGER`, `tag_id INTEGER`, `tag_name TEXT`, `weight INTEGER`, `PRIMARY KEY (app_id, tag_id)`
- `PriceHistory`: `app_id INTEGER`, `date_utc TEXT`, `price_cents INTEGER`, `discount_pct INTEGER`, `PRIMARY KEY (app_id, date_utc)`
- `UserFlags`: `app_id INTEGER PRIMARY KEY`, `is_owned INTEGER DEFAULT 0`, `is_hidden INTEGER DEFAULT 0`, `is_shortlisted INTEGER DEFAULT 0`
- `FilterPresets`: `id INTEGER PRIMARY KEY AUTOINCREMENT`, `name TEXT UNIQUE`, `payload_json TEXT`
- `SyncState`: `key TEXT PRIMARY KEY`, `value TEXT`, `updated_utc TEXT`
- `GamesFts`: Virtual FTS5 table indexing `app_id`, `name`, `short_description`.

## Engineering Rules
- SOLID design, minimal diffs, KISS.
- Parameterized SQL only (zero string interpolation for queries).
- All SQLite schema migrations must be idempotent (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`).
- Strict TypeScript, standalone Angular components, no unrequested mock data in production endpoints.
- Color Palette (Dark Cockpit): Background `#0e1217`, Surface `#161c24`, Accent/Include `#22c55e`, Exclude `#ef4444`, Discount `#f59e0b`, tabular monospace numerals on all gauges/metrics.
