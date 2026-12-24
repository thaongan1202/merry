# MerryMetrics

**Explore Christmas Through Data.** · *A Christmas Written in Lights.*

MerryMetrics is an end-to-end, zero-cost Data Engineering and creative WebGL portfolio project exploring Christmas weather worldwide through a real-time custom Three.js Christmas Earth, DuckDB analytical SQL, validated static JSON contracts, and real historical observations (2016–2025).

## Screenshots

| Opening Sequence | Explore — 3D Christmas Earth | City Details & Countdown |
|---|---|---|
| ![Opening](docs/screenshots/01-opening.png) | ![Explore](docs/screenshots/02-explore-globe.png) | ![Rovaniemi Details](docs/screenshots/03-city-details.png) |

| Regional 3D Columns | Time Machine (2016–2025) | Compare Mode |
|---|---|---|
| ![Regional Columns](docs/screenshots/04-regional-view.png) | ![Time Machine](docs/screenshots/05-time-machine.png) | ![Compare](docs/screenshots/07-compare.png) |

| Analytics Observatory | Mobile Explore | Mobile City Sheet |
|---|---|---|
| ![Analytics](docs/screenshots/06-analytics.png) | ![Mobile Explore](docs/screenshots/08-mobile-explore.png) | ![Mobile City](docs/screenshots/09-mobile-city.png) |

## Key Features

- **Custom Real-Time Three.js Christmas Earth**: Deep burgundy-black ocean, Natural Earth (`world-atlas`) coastlines & country borders, **20k–85k** pole-corrected glowing ruby/champagne land particles (GLSL), outer Fibonacci dotted atmospheric shell, whisper-soft Fresnel halo, orbital constellation mesh, and smooth quaternion camera transitions.
- **4 Integrated Modes**:
  - **Explore**: Fullscreen Earth, city search (`⌘K`), frosted obsidian City Details panel, live IANA timezone Christmas countdown, regional 3D `InstancedMesh` data columns, downloadable Christmas Data Postcard.
  - **Time Machine (`2016–2025`)**: Champagne bottom timeline with play/pause, speed control, Temperature & Snowfall modes, preserving camera orientation and selected city.
  - **Analytics**: Dark-luxury Recharts observatory covering coldest/warmest cities, continent comparison, 2016–2025 trends, snowfall frequency, forecast anomalies, and Vietnam vs World.
  - **Compare**: Dual-city comparison (default Ho Chi Minh City vs Rovaniemi) with an animated champagne great-circle arc and historical comparison chart.
- **Atmosphere & Celebrations**: 3-layer drifting ambient snow (`Off / Low / Normal`), subtle shooting stars, skippable intro sequence, real midnight Dec 25 celebration engine (with explicit *Preview Christmas Magic*), and optional muted-by-default procedural Web Audio soundscape.
- **Zero-Cost Data Pipeline**: BeautifulSoup Wikipedia scraper, scored Open-Meteo geocoder with overrides, batched current/forecast/historical ingestion with retries & `Retry-After`, quality validation, idempotent DuckDB upserts, atomic JSON export, and fresh-runner bootstrap.

## Verified Dataset Coverage (`2026-12-23T17:15:00Z`)

- **53 / 53** verified cities (37 Wikipedia capitals + 16 curated destinations across all 6 inhabited continents, including 5 Vietnamese cities: Ho Chi Minh City, Hanoi, Da Lat, Sa Pa, Da Nang).
- **53 / 53** current weather snapshots · **530 / 530** historical Dec 25 records (2016–2025) · **53 / 53** Dec 25, 2026 forecasts.
- Data quality: **689 accepted, 0 rejected, 0 warnings** (`~334 KB` across 7 JSON files).

## Quick Start

```sh
make setup      # Install Python (.venv) and frontend dependencies
make pipeline   # Run full ETL pipeline (scrape -> geocode -> ingest -> validate -> DuckDB -> JSON)
make check      # Run Ruff, pytest, ESLint, Prettier, tsc, frontend tests, and Vite build
make dev        # Launch local Vite development server
```

Incremental weather refresh (only ~6 Open-Meteo API calls):

```sh
make update
```

## Statistical Integrity Notes

- **Snowfall frequency** = `(valid Dec 25 dates with snowfall_sum > 0 cm) / (valid Dec 25 dates with non-null snowfall_sum)`. Missing values are excluded from the denominator. It is **not** a forecast probability or ground snow-cover rate (*White Christmas*).
- **Geographical averages** represent tracked cities only.
- **Forecast anomaly** compares forecast daily mean temperature against historical Dec 25 daily mean temperature.
- Decorative particles, snow overlay, orbital constellation lines, and optional Santa route are strictly artistic and visually separate from measured weather observations.

## Documentation

- Visuals & 3D: [VISUAL_DESIGN.md](docs/VISUAL_DESIGN.md), [VISUAL_REFERENCE_ANALYSIS.md](docs/VISUAL_REFERENCE_ANALYSIS.md), [UI_CUSTOMIZATION.md](docs/UI_CUSTOMIZATION.md), [ASSET_ATTRIBUTION.md](docs/ASSET_ATTRIBUTION.md), [FRONTEND_WALKTHROUGH_VI.md](docs/FRONTEND_WALKTHROUGH_VI.md)
- Data Engineering: [ARCHITECTURE.md](docs/ARCHITECTURE.md), [DATA_SOURCES.md](docs/DATA_SOURCES.md), [DATA_DICTIONARY.md](docs/DATA_DICTIONARY.md), [DATA_PIPELINE.md](docs/DATA_PIPELINE.md), [DATA_QUALITY.md](docs/DATA_QUALITY.md), [DECISIONS.md](docs/DECISIONS.md)
- Operations & QA: [DEVELOPMENT.md](docs/DEVELOPMENT.md), [DEPLOYMENT.md](docs/DEPLOYMENT.md), [TEST_REPORT.md](docs/TEST_REPORT.md), [IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md)
- Vietnamese DE Learning Guides: [LEARNING_GUIDE.md](docs/LEARNING_GUIDE.md), [PROJECT_WALKTHROUGH_VI.md](docs/PROJECT_WALKTHROUGH_VI.md), [INTERVIEW_QA_VI.md](docs/INTERVIEW_QA_VI.md)

## Attribution

Data by [Open-Meteo](https://open-meteo.com/) & Copernicus ERA5 (`CC BY 4.0`), [Wikipedia](https://en.wikipedia.org/wiki/List_of_national_capitals) (`CC BY-SA 4.0`), and [Natural Earth](https://www.naturalearthdata.com/) via `world-atlas` (Public Domain). Typography: Cormorant Garamond & Manrope (OFL). Visual inspiration credit: George Railean (*Global Energy Consumption Dashboard*).
