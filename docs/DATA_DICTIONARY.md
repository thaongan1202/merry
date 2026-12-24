# Data Dictionary

All datasets use UTF-8 encoding, explicit `null` for missing measurements (never converted to `0`), and canonical units:
- **Temperature:** `°C`
- **Snowfall:** `cm`
- **Precipitation:** `mm`
- **Wind speed:** `km/h`
- **Humidity:** `%`
- **Absolute timestamps:** UTC ISO-8601 (`YYYY-MM-DDTHH:MM:SSZ`)
- **Local calendar dates:** `YYYY-MM-DD` in each city's IANA timezone

## DuckDB Tables (`sql/schema.sql`)

| Table | Grain | Primary Key | Foreign Key |
|---|---|---|---|
| `dim_city` | One verified geographical city | `city_id` | — |
| `fact_weather` | One city at one UTC observation instant | `(city_id, observed_at)` | `city_id -> dim_city.city_id` |
| `fact_christmas` | One city on one local Dec 25 date (2016–2025) | `(city_id, christmas_date)` | `city_id -> dim_city.city_id` |
| `fact_forecast` | One city for one forecasted Dec 25 local date | `(city_id, forecast_date)` | `city_id -> dim_city.city_id` |
| `etl_run_log` | One pipeline load execution | `run_id` | — |

### `dim_city`
| Column | Type | Nullable | Description |
|---|---|---|---|
| `city_id` | VARCHAR | No | Deterministic slug `{country_code_lower}_{city_slug}` (e.g., `fi_rovaniemi`) |
| `city` | VARCHAR | No | Display city name |
| `country` | VARCHAR | No | Country or territory name |
| `country_code` | VARCHAR(2) | No | ISO 3166-1 alpha-2 uppercase code |
| `continent` | VARCHAR | Yes | Continent grouping |
| `category` | VARCHAR | No | `vietnam`, `christmas`, `global_capital`, or `timezone_anchor` |
| `latitude` | DOUBLE | No | Decimal degrees (`-90` to `90`) |
| `longitude` | DOUBLE | No | Decimal degrees (`-180` to `180`) |
| `elevation` | DOUBLE | Yes | Elevation in meters (from Open-Meteo Geocoding) |
| `timezone` | VARCHAR | No | Validated IANA timezone name |
| `population` | BIGINT | Yes | City population from GeoNames if available |
| `source` | VARCHAR | No | `wikipedia` or `curated` |
| `source_url` | VARCHAR | No | Source reference URL |
| `geocoding_status` | VARCHAR | No | `verified`, `override_verified`, `override_fallback`, or `cached` |
| `geocoding_override_reason` | VARCHAR | Yes | Rationale when an override rule applied |

### `fact_weather`
| Column | Type | Nullable | Description |
|---|---|---|---|
| `city_id` | VARCHAR | No | Foreign key to `dim_city` |
| `observed_at` | TIMESTAMPTZ | No | Observation timestamp in UTC |
| `retrieved_at` | TIMESTAMPTZ | No | Ingestion timestamp in UTC |
| `interval_seconds` | INTEGER | Yes | Provider observation interval (typically `900` s) |
| `temperature` | DOUBLE | Yes | Air temperature at 2m (`°C`) |
| `apparent_temperature` | DOUBLE | Yes | Feels-like temperature (`°C`) |
| `humidity` | DOUBLE | Yes | Relative humidity (`0–100%`) |
| `wind_speed` | DOUBLE | Yes | Wind speed at 10m (`km/h`, `>= 0`) |
| `snowfall` | DOUBLE | Yes | Snowfall over current interval (`cm`, `>= 0`) |
| `precipitation` | DOUBLE | Yes | Total precipitation over interval (`mm`, `>= 0`) |
| `weather_code` | INTEGER | Yes | WMO weather interpretation code |
| `weather_description` | VARCHAR | Yes | Human-readable WMO label |

### `fact_christmas` & `fact_forecast`
| Column | Type | Nullable | Description |
|---|---|---|---|
| `city_id` | VARCHAR | No | Foreign key to `dim_city` |
| `christmas_date` / `forecast_date` | DATE | No | Local calendar date (`YYYY-12-25`) |
| `year` | INTEGER | No | Calendar year |
| `temp_min` / `temp_mean` / `temp_max` | DOUBLE | Yes | Daily min/mean/max temperature (`°C`) |
| `snowfall_sum` | DOUBLE | Yes | Daily total snowfall (`cm`, `>= 0`) |
| `precipitation_sum` | DOUBLE | Yes | Daily total precipitation (`mm`, `>= 0`) |
| `weather_code` | INTEGER | Yes | WMO daily weather code |
| `weather_description` | VARCHAR | Yes | Human-readable WMO label |
| `retrieved_at` | TIMESTAMPTZ | Yes | Ingestion timestamp in UTC |

## Exported Static JSON Contracts (`frontend/public/data/`)

1. `cities.json` — Verified city directory (`city_count`, `cities[]`).
2. `current_weather.json` — Latest observation per city (`latest_observed_at`, `records[]`).
3. `historical_weather.json` — 2016–2025 Dec 25 observations (`years[]`, `records[]`).
4. `christmas_forecast.json` — Upcoming Dec 25 forecast or explicit `outside_horizon`/`unavailable` status (`status`, `target_date`, `days_until_target`, `records[]`).
5. `analytics.json` — Precomputed DuckDB SQL outputs (`top_coldest`, `top_hottest`, `currently_snowing`, `city_historical_stats`, `yearly_global_trends`, `continent_comparison`, `vietnam_comparison`, `forecast_vs_baseline`, `historical_coldest_record`, `historical_warmest_record`, `dataset_freshness`).
6. `metadata.json` — `schema_version`, `generated_at`, `last_successful_update`, `historical_year_range`, city counts, `data_sources[]`, `measurement_units`, `data_freshness`, `coverage`, `statistical_notes`.
7. `data_quality.json` — Machine-readable validation summary (`status`, `rows_received`, `rows_accepted`, `rows_rejected`, `duplicate_counts`, `missing_values`, `stale_current_records`, `failed_cities`, `coverage`, `warnings`).
