"""Phase 6: Execute SQL analytics and atomically export validated static JSON."""

from __future__ import annotations

import logging
import os
import re
import shutil
import tempfile
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import duckdb

from pipeline.utils.constants import (
    CANONICAL_UNITS,
    DATA_SOURCES_METADATA,
    HISTORICAL_YEARS,
    SCHEMA_VERSION,
    STALE_WEATHER_HOURS,
)
from pipeline.utils.io import read_json, sanitize_json_value, write_json_atomic
from pipeline.utils.paths import PROCESSED, PUBLIC, ROOT
from pipeline.utils.time_utils import format_utc_iso, utc_now

logger = logging.getLogger(__name__)

ANALYTICS_SQL_PATH = ROOT / "sql" / "analytics.sql"
_QUERY_MARKER = re.compile(r"^--\s*@query:\s*([a-zA-Z0-9_]+)\s*$", re.MULTILINE)


def parse_named_queries(sql_path: Path = ANALYTICS_SQL_PATH) -> dict[str, str]:
    """Parse ``-- @query: name`` blocks from a SQL file."""
    text = sql_path.read_text(encoding="utf-8")
    matches = list(_QUERY_MARKER.finditer(text))
    queries: dict[str, str] = {}
    for idx, match in enumerate(matches):
        name = match.group(1)
        start = match.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        body = text[start:end].strip().rstrip(";").strip()
        if body:
            queries[name] = body
    return queries


def _serialize_cell(value: Any) -> Any:
    if isinstance(value, datetime):
        return format_utc_iso(
            value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        )
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, float):
        return sanitize_json_value(round(value, 4))
    return sanitize_json_value(value)


def _run_query_dicts(
    con: duckdb.DuckDBPyConnection, query_sql: str
) -> list[dict[str, Any]]:
    cur = con.execute(query_sql)
    cols = [desc[0] for desc in cur.description]
    rows = cur.fetchall()
    return [{col: _serialize_cell(val) for col, val in zip(cols, row)} for row in rows]


def run_analytics(
    db_path: Path, sql_path: Path = ANALYTICS_SQL_PATH
) -> dict[str, list[dict[str, Any]]]:
    """Execute all reusable analytical SQL queries against DuckDB."""
    queries = parse_named_queries(sql_path)
    con = duckdb.connect(str(db_path), read_only=True)
    try:
        return {name: _run_query_dicts(con, sql) for name, sql in queries.items()}
    finally:
        con.close()


def _check_coverage_drop(
    new_city_count: int, new_hist_count: int, existing_dir: Path
) -> None:
    """Protect last known good published datasets from catastrophic coverage drops."""
    meta_path = existing_dir / "metadata.json"
    if not meta_path.exists():
        return
    try:
        prev_meta = read_json(meta_path)
    except Exception:
        return
    prev_cities = int(prev_meta.get("valid_city_count") or 0)
    prev_hist = int(prev_meta.get("coverage", {}).get("historical_actual_rows") or 0)
    if prev_cities >= 30 and new_city_count < int(prev_cities * 0.8):
        raise RuntimeError(
            f"Refusing to publish: city count dropped sharply ({prev_cities} -> {new_city_count})."
        )
    if prev_hist >= 200 and new_hist_count < int(prev_hist * 0.9):
        raise RuntimeError(
            f"Refusing to publish: historical row count dropped sharply ({prev_hist} -> {new_hist_count})."
        )


def export_json(
    database: Path,
    *,
    output_dir: Path | None = None,
    quality_report_path: Path | None = None,
    forecast_meta_path: Path | None = None,
    features_path: Path | None = None,
    allow_coverage_drop: bool = False,
) -> Path:
    """Export all validated static JSON datasets atomically to frontend/public/data/."""
    db_file = database / "merrymetrics.duckdb" if database.is_dir() else database
    if not db_file.exists():
        raise FileNotFoundError(f"DuckDB database not found: {db_file}")

    target_dir = output_dir or PUBLIC
    target_dir.mkdir(parents=True, exist_ok=True)
    generated_at = format_utc_iso(utc_now())

    con = duckdb.connect(str(db_file), read_only=True)
    try:
        cities_rows = _run_query_dicts(
            con,
            """
            SELECT city_id, city, country, country_code, continent, category,
                   latitude, longitude, elevation, timezone, population,
                   source, source_url, geocoding_status, geocoding_override_reason
            FROM dim_city
            ORDER BY city_id
            """,
        )
        current_rows = _run_query_dicts(
            con,
            """
            WITH ranked AS (
                SELECT *, ROW_NUMBER() OVER (PARTITION BY city_id ORDER BY observed_at DESC) AS rn
                FROM fact_weather
            )
            SELECT city_id, observed_at, retrieved_at, interval_seconds,
                   temperature, apparent_temperature, humidity, wind_speed,
                   snowfall, precipitation, weather_code, weather_description
            FROM ranked
            WHERE rn = 1
            ORDER BY city_id
            """,
        )
        hist_rows = _run_query_dicts(
            con,
            """
            SELECT city_id, christmas_date, year, temp_min, temp_mean, temp_max,
                   snowfall_sum, precipitation_sum, weather_code,
                   weather_description, retrieved_at
            FROM fact_christmas
            ORDER BY city_id, christmas_date
            """,
        )
        fc_rows = _run_query_dicts(
            con,
            """
            WITH ranked AS (
                SELECT *, ROW_NUMBER() OVER (PARTITION BY city_id ORDER BY forecast_date DESC) AS rn
                FROM fact_forecast
            )
            SELECT city_id, forecast_date, year, temp_min, temp_mean, temp_max,
                   snowfall_sum, precipitation_sum, weather_code,
                   weather_description, retrieved_at
            FROM ranked
            WHERE rn = 1
            ORDER BY city_id
            """,
        )
    finally:
        con.close()

    analytics = run_analytics(db_file)

    # Enrich city historical stats with linear trend from feature_engineering if present.
    feat_file = features_path or (PROCESSED / "city_features.json")
    trend_by_city: dict[str, float | None] = {}
    if feat_file.exists():
        try:
            for feat in read_json(feat_file).get("features", []):
                trend_by_city[feat["city_id"]] = feat.get("temp_trend_per_decade")
        except Exception as exc:
            logger.warning("Could not load city features for trends: %s", exc)

    for row in analytics.get("city_historical_stats", []):
        row["temp_trend_per_decade"] = trend_by_city.get(row["city_id"])

    # Quality report metadata
    dq_file = quality_report_path or (
        PROCESSED / "validated" / "data_quality_report.json"
    )
    data_quality = (
        read_json(dq_file)
        if dq_file.exists()
        else {
            "executed_at": generated_at,
            "status": "unknown",
            "rows_received": 0,
            "rows_accepted": 0,
            "rows_rejected": 0,
            "coverage": {},
        }
    )

    # Forecast metadata (preserves explicit outside_horizon/unavailable state).
    fc_meta_file = forecast_meta_path or (
        PROCESSED / "validated" / "christmas_forecast.json"
    )
    fc_meta: dict[str, Any] = {
        "status": "available" if fc_rows else "unavailable",
        "target_date": fc_rows[0]["forecast_date"] if fc_rows else None,
        "retrieved_at": fc_rows[0]["retrieved_at"] if fc_rows else generated_at,
        "days_until_target": None,
        "max_horizon_days": 15,
    }
    if fc_meta_file.exists():
        try:
            raw_fc_meta = read_json(fc_meta_file)
            fc_meta = {
                "status": raw_fc_meta.get("status", fc_meta["status"]),
                "target_date": raw_fc_meta.get("target_date", fc_meta["target_date"]),
                "retrieved_at": raw_fc_meta.get(
                    "retrieved_at", fc_meta["retrieved_at"]
                ),
                "days_until_target": raw_fc_meta.get("days_until_target"),
                "max_horizon_days": raw_fc_meta.get("max_horizon_days", 15),
            }
        except Exception as exc:
            logger.warning("Could not read forecast metadata: %s", exc)

    if not allow_coverage_drop:
        _check_coverage_drop(len(cities_rows), len(hist_rows), target_dir)

    freshness = (analytics.get("dataset_freshness") or [{}])[0]
    latest_observed_at = freshness.get("latest_observed_at")
    expected_hist = len(cities_rows) * len(HISTORICAL_YEARS)
    failed_cities = data_quality.get("failed_cities", [])

    metadata = {
        "schema_version": SCHEMA_VERSION,
        "generated_at": generated_at,
        "last_successful_update": latest_observed_at or generated_at,
        "historical_year_range": {
            "start": min(HISTORICAL_YEARS),
            "end": max(HISTORICAL_YEARS),
            "years": list(HISTORICAL_YEARS),
        },
        "tracked_city_count": len(cities_rows),
        "valid_city_count": len(cities_rows),
        "failed_city_count": len(failed_cities),
        "data_sources": DATA_SOURCES_METADATA,
        "measurement_units": CANONICAL_UNITS,
        "data_freshness": {
            "latest_observed_at": latest_observed_at,
            "latest_retrieved_at": freshness.get("latest_retrieved_at"),
            "stale_threshold_hours": STALE_WEATHER_HOURS,
        },
        "coverage": {
            "current_cities_covered": len(current_rows),
            "current_coverage_pct": (
                round(len(current_rows) / len(cities_rows) * 100.0, 2)
                if cities_rows
                else 0.0
            ),
            "historical_expected_rows": expected_hist,
            "historical_actual_rows": len(hist_rows),
            "historical_coverage_pct": (
                round(len(hist_rows) / expected_hist * 100.0, 2)
                if expected_hist
                else 0.0
            ),
            "forecast_status": fc_meta["status"],
            "forecast_target_date": fc_meta["target_date"],
            "forecast_cities_covered": len(fc_rows),
        },
        "statistical_notes": {
            "snowfall_frequency": (
                "Calculated as (valid Dec 25 dates with snowfall_sum > 0 cm) / "
                "(valid Dec 25 dates with non-null snowfall_sum). Not a forecast "
                "probability and not equivalent to ground snow cover (White Christmas)."
            ),
            "geographical_averages": (
                "Continent and global averages reflect ONLY the tracked cities in this "
                "dataset, not entire continents or countries."
            ),
            "forecast_anomaly": (
                "Calculated as forecast daily mean temperature minus historical Dec 25 "
                "daily mean average. Instantaneous current temperatures are never "
                "compared directly to historical daily means."
            ),
        },
    }

    # Build final JSON payloads
    payloads: dict[str, Any] = {
        "cities.json": {
            "schema_version": SCHEMA_VERSION,
            "generated_at": generated_at,
            "city_count": len(cities_rows),
            "cities": cities_rows,
        },
        "current_weather.json": {
            "schema_version": SCHEMA_VERSION,
            "generated_at": generated_at,
            "latest_observed_at": latest_observed_at,
            "record_count": len(current_rows),
            "records": current_rows,
        },
        "historical_weather.json": {
            "schema_version": SCHEMA_VERSION,
            "generated_at": generated_at,
            "years": list(HISTORICAL_YEARS),
            "record_count": len(hist_rows),
            "records": hist_rows,
        },
        "christmas_forecast.json": {
            "schema_version": SCHEMA_VERSION,
            "generated_at": generated_at,
            **fc_meta,
            "record_count": len(fc_rows),
            "records": fc_rows,
        },
        "analytics.json": {
            "schema_version": SCHEMA_VERSION,
            "generated_at": generated_at,
            "top_coldest": analytics.get("top_coldest", []),
            "top_hottest": analytics.get("top_hottest", []),
            "currently_snowing": analytics.get("currently_snowing", []),
            "city_historical_stats": analytics.get("city_historical_stats", []),
            "yearly_global_trends": analytics.get("yearly_global_trends", []),
            "continent_comparison": analytics.get("continent_comparison", []),
            "vietnam_comparison": analytics.get("vietnam_comparison", []),
            "forecast_vs_baseline": analytics.get("forecast_vs_baseline", []),
            "historical_coldest_record": (
                (analytics.get("historical_extremes") or [None])[0]
            ),
            "historical_warmest_record": (
                (analytics.get("historical_warmest") or [None])[0]
            ),
            "dataset_freshness": freshness,
        },
        "metadata.json": metadata,
        "data_quality.json": data_quality,
    }

    # Atomic staged write: write all files to a temp dir first, validate readability,
    # then atomically replace each file in target_dir.
    staging_dir = Path(tempfile.mkdtemp(dir=target_dir.parent, prefix=".export_stage_"))
    try:
        for filename, data in payloads.items():
            write_json_atomic(staging_dir / filename, data, indent=2)
        # Verify every staged file parses cleanly and is non-empty.
        for filename in payloads:
            staged_file = staging_dir / filename
            if not staged_file.exists() or staged_file.stat().st_size == 0:
                raise RuntimeError(f"Staged JSON file is empty: {filename}")
            read_json(staged_file)

        for filename in payloads:
            os.replace(staging_dir / filename, target_dir / filename)
    finally:
        if staging_dir.exists():
            shutil.rmtree(staging_dir, ignore_errors=True)

    logger.info("Exported %d validated JSON files to %s", len(payloads), target_dir)
    return target_dir
