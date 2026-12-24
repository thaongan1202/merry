# Data Quality Report

Latest verified snapshot: **2026-12-23T17:26:12Z** (`frontend/public/data/data_quality.json`).

## Results Summary

| Dataset | Received | Accepted | Rejected | Coverage |
|---|---|---|---|---|
| `cities` | 53 | 53 | 0 | 53 / 53 (100.0%) |
| `current` | 53 | 53 | 0 | 53 / 53 (100.0%) |
| `historical` | 530 | 530 | 0 | 530 / 530 (100.0%) |
| `forecast` | 53 | 53 | 0 | 53 / 53 (100.0%, `2026-12-25`) |
| **Total** | **689** | **689** | **0** | **PASSED (0 warnings)** |

## Validation Rules Enforced (`pipeline/quality/validate.py`)

- Required identifiers (`city_id`, `city`, `country`, `observed_at`, dates)
- Latitude within `[-90, 90]`, longitude within `[-180, 180]`
- Valid IANA timezone identifiers via Python `zoneinfo`
- Zero duplicate `city_id`, `(city_id, observed_at)`, `(city_id, christmas_date)`, `(city_id, forecast_date)`
- Referential integrity (no orphan `city_id` across fact tables)
- Humidity within `[0, 100]`
- Non-negative snowfall and precipitation
- `temp_min <= temp_max`
- `temp_mean` within `[temp_min - 0.1, temp_max + 0.1]` (drift `0.1–0.5` logged as warning; `> 0.5` rejected)
- Historical dates strictly `YYYY-12-25` in `2016–2025`
- Stale current weather flagged when observation age exceeds `3 hours`
- Missing snowfall explicitly counted and preserved as `NULL` (never converted to `0`)
- Coverage drop protection during export (blocks publication if cities drop >20% or history drops >10%)

## Notable Quality Issue Resolved During Implementation

- **Quebec City (`ca_quebec_city`)**: Initial geocoding query `"Quebec City"` returned no confident match from Open-Meteo. Updating the query to `"Québec"` with a documented override (`GEOCODING_OVERRIDES["ca_quebec_city"]`) resolved the city accurately with elevation `54.0 m`, population `531,902`, and `America/Toronto` timezone.
- **Wikimedia User-Agent**: Initial `HttpClient` used `session.headers.setdefault("User-Agent", ...)`, leaving `requests`' default header and triggering HTTP 403 from Wikipedia. Switched to direct header assignment.
