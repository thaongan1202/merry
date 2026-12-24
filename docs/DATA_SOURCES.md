# Verified Data Sources

All sources were verified with live HTTP requests on **2026-12-23 / 2026-12-24 UTC** via `scripts/explore_sources.py` (see `notebooks/01_data_source_exploration.ipynb`).

## Summary Matrix

| Source | Endpoint / URL | Auth | Free Quota / Policy | License & Attribution |
|---|---|---|---|---|
| Wikipedia — List of national capitals | `https://en.wikipedia.org/wiki/List_of_national_capitals` | None | Polite crawling with descriptive `User-Agent`; `robots.txt` checked (HTTP 200) | CC BY-SA 4.0 — attribute Wikipedia contributors |
| Open-Meteo Geocoding API | `https://geocoding-api.open-meteo.com/v1/search` | None | Non-commercial free tier: 600/min, 5,000/hr, 10,000/day | CC BY 4.0 (GeoNames data) |
| Open-Meteo Forecast API | `https://api.open-meteo.com/v1/forecast` | None | Non-commercial free tier (shared IP limits; weighted calls apply for >10 vars or >2 weeks) | CC BY 4.0 — credit Open-Meteo & upstream weather agencies |
| Open-Meteo Historical Weather API | `https://archive-api.open-meteo.com/v1/archive` | None | Non-commercial free tier (ERA5 reanalysis back to 1940) | CC BY 4.0 (Copernicus ERA5 / Open-Meteo) |
| three-globe Earth textures | `frontend/public/textures/earth-{dark,day}.jpg` | None (local asset) | MIT package (`three-globe`), 93 KB dark / 239 KB day | MIT / NASA Visible Earth imagery (temporary dev texture) |

## Technical Behavior Verified Live

### 1. Wikipedia (`List_of_national_capitals`)
- HTTP 200 (`588 KB`), requires a custom descriptive `User-Agent` (default `python-requests/x.y` receives HTTP 403 per Wikimedia robot policy).
- Contains 1 `wikitable` with headers `['City/Town', 'Country/Territory', 'Continent', 'Notes']` and 272 data rows.
- Contains parenthetical qualifiers (e.g., `"Abidjan (former capital; still hosts some government offices)"`), footnotes (`sup.reference`), and merged cells (`rowspan`/`colspan`).
- **Decision:** Identify tables by normalized header names, never hardcoded indexes. Supplement with 16 curated non-capital Vietnam/Christmas/timezone-anchor destinations (`source = "curated"`).

### 2. Open-Meteo Geocoding API
- Fields: `id`, `name`, `latitude`, `longitude`, `elevation`, `feature_code`, `country_code`, `admin1`, `timezone`, `population`.
- **Ambiguity observed:**
  - `Hanoi` returns both `PPLC` (national capital, pop 8.05M, `Asia/Bangkok`) and `PPLA2` (Cầu Giấy District, `Asia/Ho_Chi_Minh`).
  - `London` returns GB capital plus Canada/US cities.
  - `Quebec City` returns empty results unless queried as `Québec`.
- **Decision:** Score candidates by `country_code`, `admin1`, `feature_code`, normalized name, distance to reference coordinates, population, and valid IANA timezone. Never pick `results[0]` blindly. Maintain `GEOCODING_OVERRIDES` for ambiguous cases and cache results persistently.

### 3. Open-Meteo Forecast API
- Supports batched comma-separated coordinates (`latitude=...&longitude=...`). Returns a JSON array when >1 coordinates are requested and a single JSON object for 1 coordinate.
- Current parameters requested with `timezone=UTC`: `temperature_2m` (°C), `apparent_temperature` (°C), `relative_humidity_2m` (%), `weather_code` (WMO), `wind_speed_10m` (km/h), `snowfall` (cm), `precipitation` (mm). Interval = `900s` (15 minutes).
- Dec 25 forecast queried with `start_date=YYYY-12-25&end_date=YYYY-12-25&timezone=auto` (valid up to 15 days ahead). Outside the horizon, pipeline emits explicit `status: "outside_horizon"` without fabricating values.

### 4. Open-Meteo Historical Weather API (ERA5)
- Supports batched coordinates + `timezone=auto` for exact local calendar dates (`YYYY-12-25`).
- Variables: `temperature_2m_max`, `temperature_2m_min`, `temperature_2m_mean` (°C), `snowfall_sum` (cm), `precipitation_sum` (mm), `weather_code` (WMO).
- Coverage verified: **530/530** observations across 53 cities × 10 years (2016–2025) with 0 missing values in the current snapshot.
- **Limitation:** `snowfall_sum` measures snowfall during December 25, **not** snow cover already lying on the ground. Reanalysis data uses gridded ~0.25° resolution (slight grid-point coordinate offset relative to city centers).

### 5. API Usage Accounting
- Full initial pipeline (53 cities): 1 Wikipedia GET + 53 Geocoding GETs (first run only; 0 on cached reruns) + 3 current GETs + 3 forecast GETs + 30 archive GETs (10 years × 3 batches) = **~90 total requests** (~37 without geocoding).
- Hourly incremental update (`make update`): 3 current GETs + 3 forecast GETs = **6 requests/run** (~144 requests/day = **1.44%** of Open-Meteo's 10,000/day free limit).

### 6. Alternatives Considered
- **NOAA / Meteostat / Visual Crossing:** Require API keys or have sparser global station coverage without payment info; Open-Meteo ERA5 offers gap-free global daily grids with keyless non-commercial access.
- **REST Countries API:** Useful for metadata backup, but Wikipedia satisfies the real BeautifulSoup scraping requirement cleanly.
