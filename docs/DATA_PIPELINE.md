# Data Pipeline Guide

MerryMetrics separates ETL execution into independent, replayable, idempotent stages orchestrated by `pipeline/main.py`.

## Stage Flow

1. **Extract (`pipeline/extract/`)**
   - `scrape_cities.py`: Fetches Wikipedia's `List_of_national_capitals`, locates the table by header name, expands `rowspan`/`colspan`, strips citations/parentheticals, deduplicates, and merges with curated priority destinations. Saves HTML + JSON in `data/raw/wikipedia/` and `data/raw/candidates/`.
   - `geocode.py`: Scores Open-Meteo Geocoding results using country code, admin1, feature code, name match, proximity to reference coordinates, population, and IANA timezone validity. Applies documented `GEOCODING_OVERRIDES`. Persists cache in `data/processed/geocoding_cache.json` (and seeds from committed `frontend/public/data/cities.json`).
   - `fetch_current.py`: Batches 25 cities/request against Open-Meteo Forecast API with `timezone=UTC`.
   - `fetch_forecast.py`: Queries Dec 25 daily forecast when within the 15-day ahead horizon; otherwise writes an explicit `outside_horizon` status without fabricating data.
   - `fetch_historical.py`: Queries Dec 25 daily ERA5 history (`2016–2025`) in batches of 25 with `timezone=auto` for exact local calendar dates. Skips already-cached city/year pairs unless `--refresh` is passed.

2. **Transform (`pipeline/transform/`)**
   - `clean_cities.py`: Unicode NFC normalization, uppercase ISO codes, coordinate rounding, timezone validation flag, deduplication.
   - `clean_weather.py`: Canonical unit conversion (°C, cm, mm, km/h, %), UTC timestamp formatting, `-0.0` normalization, explicit `null` preservation.
   - `feature_engineering.py`: Snowfall frequency (`snow_days / valid_snow_years`), linear OLS temperature trend (°C/decade for `n >= 3`), forecast daily mean anomaly vs historical daily mean.

3. **Quality (`pipeline/quality/validate.py`)**
   - Checks required fields, coordinate bounds, IANA timezone validity, duplicates, orphan foreign keys, humidity `0–100`, non-negative snowfall/precipitation, `temp_min <= temp_max`, `temp_mean` range drift, Dec 25 date format, historical coverage, and stale current weather (`> 3h`).
   - Quarantines invalid rows to `data/processed/validated/rejected_rows.json` and emits `data_quality_report.json`.

4. **Load & Analytics (`pipeline/load/load_duckdb.py`, `sql/`)**
   - Applies `sql/schema.sql` and executes transactional `INSERT ... ON CONFLICT DO UPDATE` upserts inside `BEGIN TRANSACTION` ... `COMMIT`. Logs each execution in `etl_run_log`.

5. **Export (`pipeline/load/export_json.py`)**
   - Executes all `-- @query:` blocks in `sql/analytics.sql`.
   - Guards against severe coverage drops compared to existing published metadata.
   - Writes all 7 JSON files to a staging directory with `allow_nan=False`, verifies readability and non-empty size, then atomically replaces `frontend/public/data/*.json`.

## Ephemeral Runner Bootstrap (`pipeline/bootstrap.py`)

When running `make update` on a brand-new clone or GitHub Actions runner where `data/raw/`, `data/processed/`, and `database/` do not exist, `pipeline/main.py` automatically seeds local geocoding and historical caches from committed `frontend/public/data/*.json` before calling Open-Meteo Forecast API.

## Resilience Features

- Custom Wikimedia-compliant `User-Agent`
- Request throttling (`min_interval`)
- Retries with exponential backoff on timeouts, connection errors, HTTP 429, and 5xx
- Respects `Retry-After` headers (seconds or HTTP-date)
- Preserves last known good raw/exported files if an external API fails
