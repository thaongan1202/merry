# Proposed DuckDB contracts

Fields are required unless marked optional. Use SQL NULL and JSON null for unknown values. Preserve measured zeros. Reject missing keys. Upsert by primary key to prevent duplicate imports.

| Table and grain | Primary key | Foreign key |
|---|---|---|
| dim_city, one resolved place | city_id | none |
| fact_weather, one city and instant | city_id, observed_at | city_id → dim_city.city_id |
| fact_christmas, one city and local December 25 | city_id, christmas_date | city_id → dim_city.city_id |

| Table | Fields | Type and meaning | Optional |
|---|---|---|---|
| All | city_id | VARCHAR stable place identifier | no |
| dim_city | city, country, country_code, timezone | VARCHAR names, ISO alpha-2 code and IANA zone | no |
| dim_city | continent | VARCHAR region | yes |
| dim_city | latitude, longitude | DOUBLE decimal degrees | no |
| fact_weather | observed_at | TIMESTAMPTZ instant exported in UTC | no |
| fact_weather | temperature, apparent_temperature | DOUBLE °C | yes |
| fact_weather | humidity | DOUBLE % | yes |
| fact_weather | wind_speed | DOUBLE km/h | yes |
| fact_weather | snowfall | DOUBLE cm per verified interval | yes |
| fact_weather | weather_code | INTEGER provider code | yes |
| fact_christmas | christmas_date | DATE in city zone | no |
| fact_christmas | temp_min, temp_mean, temp_max | DOUBLE °C | yes |
| fact_christmas | snowfall_sum | DOUBLE cm per local day | yes |
| fact_christmas | precipitation_sum | DOUBLE mm per local day | yes |

Derive dates in the city zone before grouping. Export the local date as HistoricalWeather.date. Review the provisional TypeScript contracts after source exploration.
