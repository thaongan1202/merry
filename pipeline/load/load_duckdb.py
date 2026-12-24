"""Phase 5: Transactional, idempotent loader into DuckDB."""

from __future__ import annotations

import logging
import uuid
from pathlib import Path

import duckdb

from pipeline.utils.io import read_json
from pipeline.utils.paths import DATABASE, ROOT
from pipeline.utils.time_utils import format_utc_iso, utc_now

logger = logging.getLogger(__name__)

SCHEMA_PATH = ROOT / "sql" / "schema.sql"
DEFAULT_DB_PATH = DATABASE / "merrymetrics.duckdb"


def _connect(db_path: Path) -> duckdb.DuckDBPyConnection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    return duckdb.connect(str(db_path))


def init_schema(con: duckdb.DuckDBPyConnection, schema_sql: Path = SCHEMA_PATH) -> None:
    """Create database tables and constraints if they do not exist."""
    ddl = schema_sql.read_text(encoding="utf-8")
    con.execute(ddl)


def load_duckdb(
    validated_data: Path,
    *,
    db_path: Path | None = None,
    mode: str = "pipeline",
) -> Path:
    """Load validated JSON staging files into DuckDB atomically and idempotently."""
    validated_dir = validated_data if validated_data.is_dir() else validated_data.parent
    target_db = db_path or DEFAULT_DB_PATH

    cities_data = read_json(validated_dir / "cities.json").get("cities", [])
    current_data = read_json(validated_dir / "current_weather.json").get("records", [])
    hist_path = validated_dir / "historical_weather.json"
    hist_data = read_json(hist_path).get("records", []) if hist_path.exists() else []
    fc_path = validated_dir / "christmas_forecast.json"
    fc_data = read_json(fc_path).get("records", []) if fc_path.exists() else []

    run_id = f"{utc_now().strftime('%Y%m%dT%H%M%SZ')}_{uuid.uuid4().hex[:8]}"
    executed_at = format_utc_iso(utc_now())

    con = _connect(target_db)
    try:
        init_schema(con)
        con.execute("BEGIN TRANSACTION")

        for c in cities_data:
            con.execute(
                """
                INSERT INTO dim_city (
                    city_id, city, country, country_code, continent, category,
                    latitude, longitude, elevation, timezone, population,
                    source, source_url, geocoding_status, geocoding_override_reason
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (city_id) DO UPDATE SET
                    city = EXCLUDED.city,
                    country = EXCLUDED.country,
                    country_code = EXCLUDED.country_code,
                    continent = EXCLUDED.continent,
                    category = EXCLUDED.category,
                    latitude = EXCLUDED.latitude,
                    longitude = EXCLUDED.longitude,
                    elevation = EXCLUDED.elevation,
                    timezone = EXCLUDED.timezone,
                    population = EXCLUDED.population,
                    source = EXCLUDED.source,
                    source_url = EXCLUDED.source_url,
                    geocoding_status = EXCLUDED.geocoding_status,
                    geocoding_override_reason = EXCLUDED.geocoding_override_reason
                """,
                [
                    c["city_id"],
                    c["city"],
                    c["country"],
                    c["country_code"],
                    c.get("continent"),
                    c.get("category", "global_capital"),
                    c["latitude"],
                    c["longitude"],
                    c.get("elevation"),
                    c["timezone"],
                    c.get("population"),
                    c["source"],
                    c["source_url"],
                    c.get("geocoding_status", "verified"),
                    c.get("geocoding_override_reason"),
                ],
            )

        for w in current_data:
            con.execute(
                """
                INSERT INTO fact_weather (
                    city_id, observed_at, retrieved_at, interval_seconds,
                    temperature, apparent_temperature, humidity, wind_speed,
                    snowfall, precipitation, weather_code, weather_description
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (city_id, observed_at) DO UPDATE SET
                    retrieved_at = EXCLUDED.retrieved_at,
                    interval_seconds = EXCLUDED.interval_seconds,
                    temperature = EXCLUDED.temperature,
                    apparent_temperature = EXCLUDED.apparent_temperature,
                    humidity = EXCLUDED.humidity,
                    wind_speed = EXCLUDED.wind_speed,
                    snowfall = EXCLUDED.snowfall,
                    precipitation = EXCLUDED.precipitation,
                    weather_code = EXCLUDED.weather_code,
                    weather_description = EXCLUDED.weather_description
                """,
                [
                    w["city_id"],
                    w["observed_at"],
                    w["retrieved_at"],
                    w.get("interval_seconds"),
                    w.get("temperature"),
                    w.get("apparent_temperature"),
                    w.get("humidity"),
                    w.get("wind_speed"),
                    w.get("snowfall"),
                    w.get("precipitation"),
                    w.get("weather_code"),
                    w.get("weather_description"),
                ],
            )

        for h in hist_data:
            con.execute(
                """
                INSERT INTO fact_christmas (
                    city_id, christmas_date, year, temp_min, temp_mean, temp_max,
                    snowfall_sum, precipitation_sum, weather_code,
                    weather_description, retrieved_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (city_id, christmas_date) DO UPDATE SET
                    year = EXCLUDED.year,
                    temp_min = EXCLUDED.temp_min,
                    temp_mean = EXCLUDED.temp_mean,
                    temp_max = EXCLUDED.temp_max,
                    snowfall_sum = EXCLUDED.snowfall_sum,
                    precipitation_sum = EXCLUDED.precipitation_sum,
                    weather_code = EXCLUDED.weather_code,
                    weather_description = EXCLUDED.weather_description,
                    retrieved_at = EXCLUDED.retrieved_at
                """,
                [
                    h["city_id"],
                    h["christmas_date"],
                    h["year"],
                    h.get("temp_min"),
                    h.get("temp_mean"),
                    h.get("temp_max"),
                    h.get("snowfall_sum"),
                    h.get("precipitation_sum"),
                    h.get("weather_code"),
                    h.get("weather_description"),
                    h.get("retrieved_at"),
                ],
            )

        for f in fc_data:
            con.execute(
                """
                INSERT INTO fact_forecast (
                    city_id, forecast_date, year, temp_min, temp_mean, temp_max,
                    snowfall_sum, precipitation_sum, weather_code,
                    weather_description, retrieved_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (city_id, forecast_date) DO UPDATE SET
                    year = EXCLUDED.year,
                    temp_min = EXCLUDED.temp_min,
                    temp_mean = EXCLUDED.temp_mean,
                    temp_max = EXCLUDED.temp_max,
                    snowfall_sum = EXCLUDED.snowfall_sum,
                    precipitation_sum = EXCLUDED.precipitation_sum,
                    weather_code = EXCLUDED.weather_code,
                    weather_description = EXCLUDED.weather_description,
                    retrieved_at = EXCLUDED.retrieved_at
                """,
                [
                    f["city_id"],
                    f["forecast_date"],
                    f["year"],
                    f.get("temp_min"),
                    f.get("temp_mean"),
                    f.get("temp_max"),
                    f.get("snowfall_sum"),
                    f.get("precipitation_sum"),
                    f.get("weather_code"),
                    f.get("weather_description"),
                    f.get("retrieved_at"),
                ],
            )

        con.execute(
            """
            INSERT INTO etl_run_log (
                run_id, executed_at, mode, status,
                cities_loaded, current_loaded, historical_loaded, forecast_loaded, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                run_id,
                executed_at,
                mode,
                "success",
                len(cities_data),
                len(current_data),
                len(hist_data),
                len(fc_data),
                "Transactional idempotent upsert completed.",
            ],
        )

        con.execute("COMMIT")

        counts = _table_counts(con)
        logger.info(
            "DuckDB load complete (%s): dim_city=%d, fact_weather=%d, fact_christmas=%d, fact_forecast=%d",
            target_db.name,
            counts["dim_city"],
            counts["fact_weather"],
            counts["fact_christmas"],
            counts["fact_forecast"],
        )
    except Exception:
        try:
            con.execute("ROLLBACK")
        except Exception:
            pass
        raise
    finally:
        con.close()

    return target_db


def _table_counts(con: duckdb.DuckDBPyConnection) -> dict[str, int]:
    return {
        table: int(con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0])
        for table in ("dim_city", "fact_weather", "fact_christmas", "fact_forecast")
    }


def get_table_counts(db_path: Path = DEFAULT_DB_PATH) -> dict[str, int]:
    """Return row counts for core DuckDB tables."""
    con = duckdb.connect(str(db_path), read_only=True)
    try:
        return _table_counts(con)
    finally:
        con.close()
