# Hubertech SteamFinder

A local-first Windows desktop web application for discovering, filtering, and visualizing Windows games on Steam. It replaces checkbox-heavy store menus with a dark cockpit interface featuring radial arc dials, drag-and-drop tag buckets, a brush-to-filter 2D scatter plot, and hover microtrailer previews—running completely locally with **zero API keys required**.

## Features

- **270° Dual-Arc Radial Dials** — Independently sweep **Rating %** (`65%–100%`) and **Review Volume** (logarithmic scale `250–500,000+`) with draggable Min/Max thumbs and click-to-type center readouts.
- **Drag-and-Drop Tag Workbench** — Powered by `@angular/cdk/drag-drop` with three connected zones: **Include** (AND), **Exclude** (hard NOT), and an **Available Tag Cloud** dynamically sized by matching result count. Supports left-click (include) and right-click (exclude) shortcuts.
- **Brush-to-Filter 2D Scatter Plot** — Apache ECharts Canvas plot (`log10(total_reviews)` vs. `positive_pct`). Drag a selection rectangle directly on the chart to filter the grid in real time, hover for capsule tooltips, or click a dot to inspect the game.
- **Compact Card Grid & Hover Microtrailers** — Displays header art, discount badges, review bars, prices, and top tags. Hovering for 400ms crossfades into the game's muted WebM/MP4 microtrailer when available.
- **Slide-Over Detail Drawer** — View full descriptions, Steam tags, an ECharts price-history sparkline, manual **Owned / Hidden / Shortlisted** flags, and a `steam://store/{id}` launch link without losing scroll position or filters.
- **FTS5 Search & Saved Presets** — Full-text search across titles and descriptions paired with persistent filter presets stored in SQLite.
- **Keyless, Resumable Ingestion** — Pulls App IDs from SteamSpy, enriches metadata/tags/microtrailers in 200-app batches via `IStoreBrowseService/GetItems/v1`, and refines exact review counts via `ajaxappreviews/{appid}`.

## Tech Stack

- **Runtime:** .NET 10 (`net10.0`, LTS — pinned via `global.json`)
- **Backend:** ASP.NET Core 10 Minimal API (`http://127.0.0.1:5190`, local hostnames only)
- **Database:** SQLite (`WAL` mode + `FTS5`) at `%LOCALAPPDATA%\Hubertech\SteamFinder\steamfinder.db`
- **Frontend:** Angular (standalone components, Signals), `@angular/cdk/drag-drop`, Apache ECharts
- **Launcher:** PowerShell 5.1 (`run-steamfinder.ps1`)

## Project Structure

```text
Hubertech.SteamFinder.sln
├── global.json                        # Pins SDK to .NET 10
├── run-steamfinder.ps1                # Launches API and opens browser
└── src/
    ├── Hubertech.SteamFinder.Core/    # Domain models, Wilson score math, SQLite schema
    ├── Hubertech.SteamFinder.Ingest/  # Resumable SteamSpy + Steam catalog ingester
    ├── Hubertech.SteamFinder.Api/     # Minimal API + static SPA hosting (wwwroot)
    └── web/                           # Angular dark cockpit SPA
