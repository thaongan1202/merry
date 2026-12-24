-- MerryMetrics DuckDB analytical schema
-- Canonical units: °C (temperature), cm (snowfall), mm (precipitation),
-- km/h (wind_speed), % (humidity). Absolute timestamps stored in UTC.

-- Grain: one verified geographical city.
CREATE TABLE IF NOT EXISTS dim_city (
    city_id VARCHAR PRIMARY KEY,
    city VARCHAR NOT NULL,
    country VARCHAR NOT NULL,
    country_code VARCHAR(2) NOT NULL,
    continent VARCHAR,
    category VARCHAR NOT NULL DEFAULT 'global_capital',
    latitude DOUBLE NOT NULL CHECK (latitude BETWEEN -90.0 AND 90.0),
    longitude DOUBLE NOT NULL CHECK (longitude BETWEEN -180.0 AND 180.0),
    elevation DOUBLE,
    timezone VARCHAR NOT NULL,
    population BIGINT,
    source VARCHAR NOT NULL,
    source_url VARCHAR NOT NULL,
    geocoding_status VARCHAR NOT NULL,
    geocoding_override_reason VARCHAR
);

-- Grain: one city and one UTC observation instant.
CREATE TABLE IF NOT EXISTS fact_weather (
    city_id VARCHAR NOT NULL REFERENCES dim_city(city_id),
    observed_at TIMESTAMPTZ NOT NULL,
    retrieved_at TIMESTAMPTZ NOT NULL,
    interval_seconds INTEGER,
    temperature DOUBLE,
    apparent_temperature DOUBLE,
    humidity DOUBLE CHECK (humidity IS NULL OR (humidity BETWEEN 0.0 AND 100.0)),
    wind_speed DOUBLE CHECK (wind_speed IS NULL OR wind_speed >= 0.0),
    snowfall DOUBLE CHECK (snowfall IS NULL OR snowfall >= 0.0),
    precipitation DOUBLE CHECK (precipitation IS NULL OR precipitation >= 0.0),
    weather_code INTEGER,
    weather_description VARCHAR,
    PRIMARY KEY (city_id, observed_at)
);

-- Grain: one city and one local December 25 calendar date (2016-2025).
CREATE TABLE IF NOT EXISTS fact_christmas (
    city_id VARCHAR NOT NULL REFERENCES dim_city(city_id),
    christmas_date DATE NOT NULL,
    year INTEGER NOT NULL,
    temp_min DOUBLE,
    temp_mean DOUBLE,
    temp_max DOUBLE,
    snowfall_sum DOUBLE CHECK (snowfall_sum IS NULL OR snowfall_sum >= 0.0),
    precipitation_sum DOUBLE CHECK (precipitation_sum IS NULL OR precipitation_sum >= 0.0),
    weather_code INTEGER,
    weather_description VARCHAR,
    retrieved_at TIMESTAMPTZ,
    PRIMARY KEY (city_id, christmas_date)
);

-- Grain: one city and one forecasted December 25 local date.
CREATE TABLE IF NOT EXISTS fact_forecast (
    city_id VARCHAR NOT NULL REFERENCES dim_city(city_id),
    forecast_date DATE NOT NULL,
    year INTEGER NOT NULL,
    temp_min DOUBLE,
    temp_mean DOUBLE,
    temp_max DOUBLE,
    snowfall_sum DOUBLE CHECK (snowfall_sum IS NULL OR snowfall_sum >= 0.0),
    precipitation_sum DOUBLE CHECK (precipitation_sum IS NULL OR precipitation_sum >= 0.0),
    weather_code INTEGER,
    weather_description VARCHAR,
    retrieved_at TIMESTAMPTZ,
    PRIMARY KEY (city_id, forecast_date)
);

-- Grain: one ETL pipeline load execution.
CREATE TABLE IF NOT EXISTS etl_run_log (
    run_id VARCHAR PRIMARY KEY,
    executed_at TIMESTAMPTZ NOT NULL,
    mode VARCHAR NOT NULL,
    status VARCHAR NOT NULL,
    cities_loaded INTEGER NOT NULL,
    current_loaded INTEGER NOT NULL,
    historical_loaded INTEGER NOT NULL,
    forecast_loaded INTEGER NOT NULL,
    notes VARCHAR
);
