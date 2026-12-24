-- MerryMetrics reusable analytical SQL queries for DuckDB.
-- Note: Geographical averages reflect tracked cities ONLY, not entire continents/countries.
-- Snowfall frequency = snow_days (snowfall_sum > 0) / valid_snow_years (snowfall_sum IS NOT NULL).
-- It is NOT a forecast probability and NOT ground snow cover (White Christmas).

-- @query: latest_weather
WITH ranked AS (
    SELECT
        w.*,
        ROW_NUMBER() OVER (PARTITION BY w.city_id ORDER BY w.observed_at DESC) AS rn
    FROM fact_weather w
)
SELECT
    c.city_id,
    c.city,
    c.country,
    c.country_code,
    c.continent,
    c.category,
    c.timezone,
    r.observed_at,
    r.retrieved_at,
    r.temperature,
    r.apparent_temperature,
    r.humidity,
    r.wind_speed,
    r.snowfall,
    r.precipitation,
    r.weather_code,
    r.weather_description
FROM dim_city c
LEFT JOIN ranked r ON r.city_id = c.city_id AND r.rn = 1
ORDER BY c.city_id;

-- @query: top_coldest
WITH latest AS (
    SELECT
        w.city_id,
        w.temperature,
        w.apparent_temperature,
        w.snowfall,
        w.weather_description,
        w.observed_at,
        ROW_NUMBER() OVER (PARTITION BY w.city_id ORDER BY w.observed_at DESC) AS rn
    FROM fact_weather w
)
SELECT
    c.city_id, c.city, c.country, c.continent,
    l.temperature, l.apparent_temperature, l.snowfall,
    l.weather_description, l.observed_at
FROM latest l
JOIN dim_city c ON c.city_id = l.city_id
WHERE l.rn = 1 AND l.temperature IS NOT NULL
ORDER BY l.temperature ASC, c.city_id ASC
LIMIT 10;

-- @query: top_hottest
WITH latest AS (
    SELECT
        w.city_id,
        w.temperature,
        w.apparent_temperature,
        w.humidity,
        w.weather_description,
        w.observed_at,
        ROW_NUMBER() OVER (PARTITION BY w.city_id ORDER BY w.observed_at DESC) AS rn
    FROM fact_weather w
)
SELECT
    c.city_id, c.city, c.country, c.continent,
    l.temperature, l.apparent_temperature, l.humidity,
    l.weather_description, l.observed_at
FROM latest l
JOIN dim_city c ON c.city_id = l.city_id
WHERE l.rn = 1 AND l.temperature IS NOT NULL
ORDER BY l.temperature DESC, c.city_id ASC
LIMIT 10;

-- @query: currently_snowing
WITH latest AS (
    SELECT
        w.city_id,
        w.temperature,
        w.snowfall,
        w.weather_code,
        w.weather_description,
        w.observed_at,
        ROW_NUMBER() OVER (PARTITION BY w.city_id ORDER BY w.observed_at DESC) AS rn
    FROM fact_weather w
)
SELECT
    c.city_id, c.city, c.country, c.continent,
    l.temperature, l.snowfall, l.weather_code,
    l.weather_description, l.observed_at
FROM latest l
JOIN dim_city c ON c.city_id = l.city_id
WHERE l.rn = 1 AND l.snowfall IS NOT NULL AND l.snowfall > 0
ORDER BY l.snowfall DESC, l.temperature ASC, c.city_id ASC;

-- @query: city_historical_stats
SELECT
    c.city_id,
    c.city,
    c.country,
    c.continent,
    c.category,
    COUNT(h.christmas_date) AS years_observed,
    COUNT(h.temp_mean) AS temp_valid_years,
    ROUND(AVG(h.temp_mean), 2) AS mean_christmas_temp,
    ROUND(MIN(h.temp_mean), 2) AS min_christmas_mean_temp,
    ROUND(MAX(h.temp_mean), 2) AS max_christmas_mean_temp,
    ROUND(MIN(h.temp_min), 2) AS absolute_min_temp,
    ROUND(MAX(h.temp_max), 2) AS absolute_max_temp,
    SUM(CASE WHEN h.snowfall_sum IS NOT NULL AND h.snowfall_sum > 0 THEN 1 ELSE 0 END) AS snow_days,
    COUNT(h.snowfall_sum) AS valid_snow_years,
    CASE
        WHEN COUNT(h.snowfall_sum) > 0
        THEN ROUND(
            CAST(SUM(CASE WHEN h.snowfall_sum > 0 THEN 1 ELSE 0 END) AS DOUBLE)
            / COUNT(h.snowfall_sum),
            4
        )
        ELSE NULL
    END AS snowfall_frequency,
    ROUND(AVG(h.snowfall_sum), 2) AS avg_snowfall_cm,
    ARG_MIN(h.year, h.temp_mean) FILTER (WHERE h.temp_mean IS NOT NULL) AS coldest_year,
    ARG_MAX(h.year, h.temp_mean) FILTER (WHERE h.temp_mean IS NOT NULL) AS warmest_year
FROM dim_city c
LEFT JOIN fact_christmas h ON h.city_id = c.city_id
GROUP BY c.city_id, c.city, c.country, c.continent, c.category
ORDER BY c.city_id;

-- @query: yearly_global_trends
SELECT
    h.year,
    COUNT(DISTINCT h.city_id) AS cities_observed,
    COUNT(h.temp_mean) AS temp_valid_count,
    ROUND(AVG(h.temp_mean), 2) AS avg_temp_mean,
    ROUND(AVG(h.temp_min), 2) AS avg_temp_min,
    ROUND(AVG(h.temp_max), 2) AS avg_temp_max,
    COUNT(h.snowfall_sum) AS snow_valid_count,
    SUM(CASE WHEN h.snowfall_sum IS NOT NULL AND h.snowfall_sum > 0 THEN 1 ELSE 0 END) AS cities_with_snowfall,
    CASE
        WHEN COUNT(h.snowfall_sum) > 0
        THEN ROUND(
            CAST(SUM(CASE WHEN h.snowfall_sum > 0 THEN 1 ELSE 0 END) AS DOUBLE)
            / COUNT(h.snowfall_sum),
            4
        )
        ELSE NULL
    END AS tracked_snowfall_share
FROM fact_christmas h
GROUP BY h.year
ORDER BY h.year ASC;

-- @query: continent_comparison
WITH latest AS (
    SELECT
        w.city_id,
        w.temperature,
        w.snowfall,
        ROW_NUMBER() OVER (PARTITION BY w.city_id ORDER BY w.observed_at DESC) AS rn
    FROM fact_weather w
),
hist_city AS (
    SELECT
        city_id,
        AVG(temp_mean) AS city_hist_mean,
        SUM(CASE WHEN snowfall_sum IS NOT NULL AND snowfall_sum > 0 THEN 1 ELSE 0 END) AS city_snow_days,
        COUNT(snowfall_sum) AS city_valid_snow
    FROM fact_christmas
    GROUP BY city_id
)
SELECT
    COALESCE(c.continent, 'Unknown') AS continent,
    COUNT(DISTINCT c.city_id) AS tracked_cities,
    COUNT(l.temperature) AS current_temp_sample_size,
    ROUND(AVG(l.temperature), 2) AS avg_current_temp,
    ROUND(AVG(hc.city_hist_mean), 2) AS avg_historical_christmas_temp,
    SUM(CASE WHEN l.snowfall IS NOT NULL AND l.snowfall > 0 THEN 1 ELSE 0 END) AS currently_snowing_cities,
    CASE
        WHEN SUM(hc.city_valid_snow) > 0
        THEN ROUND(CAST(SUM(hc.city_snow_days) AS DOUBLE) / SUM(hc.city_valid_snow), 4)
        ELSE NULL
    END AS pooled_historical_snowfall_frequency,
    SUM(COALESCE(hc.city_valid_snow, 0)) AS total_valid_snow_observations
FROM dim_city c
LEFT JOIN latest l ON l.city_id = c.city_id AND l.rn = 1
LEFT JOIN hist_city hc ON hc.city_id = c.city_id
GROUP BY COALESCE(c.continent, 'Unknown')
ORDER BY avg_historical_christmas_temp ASC;

-- @query: vietnam_comparison
WITH latest AS (
    SELECT
        w.city_id,
        w.temperature,
        w.snowfall,
        w.weather_description,
        ROW_NUMBER() OVER (PARTITION BY w.city_id ORDER BY w.observed_at DESC) AS rn
    FROM fact_weather w
),
hist_city AS (
    SELECT
        city_id,
        COUNT(temp_mean) AS temp_valid_years,
        ROUND(AVG(temp_mean), 2) AS mean_christmas_temp,
        SUM(CASE WHEN snowfall_sum IS NOT NULL AND snowfall_sum > 0 THEN 1 ELSE 0 END) AS snow_days,
        COUNT(snowfall_sum) AS valid_snow_years
    FROM fact_christmas
    GROUP BY city_id
)
SELECT
    c.city_id,
    c.city,
    c.country,
    c.continent,
    c.category,
    l.temperature AS current_temperature,
    l.snowfall AS current_snowfall,
    hc.mean_christmas_temp,
    hc.temp_valid_years,
    hc.snow_days,
    hc.valid_snow_years,
    CASE
        WHEN hc.valid_snow_years > 0
        THEN ROUND(CAST(hc.snow_days AS DOUBLE) / hc.valid_snow_years, 4)
        ELSE NULL
    END AS snowfall_frequency
FROM dim_city c
LEFT JOIN latest l ON l.city_id = c.city_id AND l.rn = 1
LEFT JOIN hist_city hc ON hc.city_id = c.city_id
WHERE c.country_code = 'VN'
   OR c.city_id IN (
       'fi_rovaniemi', 'gb_london', 'fr_paris', 'us_new_york_city',
       'jp_tokyo', 'kr_seoul', 'au_sydney', 'mn_ulaanbaatar'
   )
ORDER BY (CASE WHEN c.country_code = 'VN' THEN 0 ELSE 1 END), hc.mean_christmas_temp DESC;

-- @query: forecast_vs_baseline
WITH latest_forecast AS (
    SELECT
        f.*,
        ROW_NUMBER() OVER (PARTITION BY f.city_id ORDER BY f.forecast_date DESC) AS rn
    FROM fact_forecast f
),
hist_city AS (
    SELECT
        city_id,
        COUNT(temp_mean) AS temp_valid_years,
        AVG(temp_mean) AS hist_mean_temp,
        AVG(temp_min) AS hist_mean_min,
        AVG(temp_max) AS hist_mean_max
    FROM fact_christmas
    GROUP BY city_id
)
SELECT
    c.city_id,
    c.city,
    c.country,
    c.continent,
    f.forecast_date,
    f.temp_min AS forecast_temp_min,
    f.temp_mean AS forecast_temp_mean,
    f.temp_max AS forecast_temp_max,
    f.snowfall_sum AS forecast_snowfall_sum,
    f.precipitation_sum AS forecast_precipitation_sum,
    f.weather_description AS forecast_weather_description,
    ROUND(hc.hist_mean_temp, 2) AS hist_mean_temp,
    hc.temp_valid_years,
    CASE
        WHEN f.temp_mean IS NOT NULL AND hc.hist_mean_temp IS NOT NULL
        THEN ROUND(f.temp_mean - hc.hist_mean_temp, 2)
        ELSE NULL
    END AS anomaly_celsius,
    CASE
        WHEN f.temp_mean IS NOT NULL AND hc.hist_mean_temp IS NOT NULL THEN
            CASE
                WHEN f.temp_mean - hc.hist_mean_temp > 0.5 THEN 'warmer'
                WHEN f.temp_mean - hc.hist_mean_temp < -0.5 THEN 'colder'
                ELSE 'near_average'
            END
        ELSE 'unavailable'
    END AS anomaly_label
FROM dim_city c
JOIN latest_forecast f ON f.city_id = c.city_id AND f.rn = 1
LEFT JOIN hist_city hc ON hc.city_id = c.city_id
ORDER BY anomaly_celsius DESC NULLS LAST, c.city_id;

-- @query: historical_extremes
SELECT
    'coldest' AS record_type,
    c.city_id,
    c.city,
    c.country,
    h.year,
    h.christmas_date,
    h.temp_mean,
    h.temp_min,
    h.temp_max,
    h.snowfall_sum
FROM fact_christmas h
JOIN dim_city c ON c.city_id = h.city_id
WHERE h.temp_mean IS NOT NULL
ORDER BY h.temp_mean ASC, h.christmas_date ASC
LIMIT 1;

-- @query: historical_warmest
SELECT
    'warmest' AS record_type,
    c.city_id,
    c.city,
    c.country,
    h.year,
    h.christmas_date,
    h.temp_mean,
    h.temp_min,
    h.temp_max,
    h.snowfall_sum
FROM fact_christmas h
JOIN dim_city c ON c.city_id = h.city_id
WHERE h.temp_mean IS NOT NULL
ORDER BY h.temp_mean DESC, h.christmas_date ASC
LIMIT 1;

-- @query: dataset_freshness
WITH latest_weather AS (
    SELECT MAX(observed_at) AS latest_observed_at, MAX(retrieved_at) AS latest_retrieved_at
    FROM fact_weather
)
SELECT
    (SELECT COUNT(*) FROM dim_city) AS tracked_cities,
    (SELECT COUNT(DISTINCT city_id) FROM fact_weather) AS cities_with_current,
    (SELECT COUNT(*) FROM fact_christmas) AS historical_records,
    (SELECT COUNT(DISTINCT year) FROM fact_christmas) AS historical_years_count,
    (SELECT COUNT(*) FROM fact_forecast) AS forecast_records,
    lw.latest_observed_at,
    lw.latest_retrieved_at
FROM latest_weather lw;
