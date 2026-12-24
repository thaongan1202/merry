# Architecture & Technical Decisions

## ADR-001: Static JSON + DuckDB instead of Backend Server & Cloud DB
- **Decision:** Run Python ETL + DuckDB locally/in GitHub Actions and publish validated static JSON files served by Vercel.
- **Why:** Zero cost, zero server maintenance, no exposed API keys, instant CDN reads (~334 KB total payload), and full SQL portfolio rigor via DuckDB.
- **Trade-off:** Data refreshes only when the pipeline runs (e.g., hourly via GitHub Actions).

## ADR-002: Open-Meteo Free Tier as Primary Weather Provider
- **Decision:** Use Open-Meteo Geocoding, Forecast, and ERA5 Archive APIs.
- **Why:** Keyless, non-commercial free tier (10,000 calls/day), batch coordinate support, `timezone=auto` local calendar dates, canonical metric units, and gap-free 2016–2025 history.
- **Trade-off:** ERA5 reanalysis uses ~0.25° grids rather than individual airport weather stations; snowfall on Dec 25 does not measure pre-existing ground snow cover.

## ADR-003: Scored Geocoding + Explicit Overrides
- **Decision:** Never select `results[0]`. Score candidates by country, feature code, admin1, distance, population, and timezone; maintain `GEOCODING_OVERRIDES`.
- **Why:** Real probes proved `"Hanoi"` returns both capital (`PPLC`) and district (`PPLA2`), and `"Quebec City"` requires `"Québec"`.

## ADR-004: Ephemeral Runner Bootstrap via Versioned JSON
- **Decision:** Seed geocoding and historical caches from committed `frontend/public/data/*.json` on fresh clones.
- **Why:** GitHub Actions runners are ephemeral and `.gitignore` excludes `database/` and `data/raw/`. Treating Actions caches as optional keeps incremental updates reliable without losing history.

## ADR-005: Defer Final Visual Design, Tokenize UI Early
- **Decision:** Build a clean, functional development interface with centralized CSS variables (`theme.css`) and globe config (`constants/config.ts`).
- **Why:** Allows complete future redesign without touching ETL, DuckDB, data contracts, countdown math, or React state logic.

## ADR-006: Node 22 Native Test Runner for Frontend Unit Tests
- **Decision:** Use `node --experimental-strip-types --test` instead of adding Vitest/Jest.
- **Why:** Zero extra dependencies, fast execution (~100 ms), directly tests pure TypeScript utilities (`countdown.ts`, `formatters.ts`).
