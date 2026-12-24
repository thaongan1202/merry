"""Phase 4D: Data quality checks, quarantine reporting, and validated dataset staging."""

from __future__ import annotations

import logging
from datetime import datetime
from pathlib import Path
from typing import Any

from pipeline.utils.constants import HISTORICAL_YEARS, STALE_WEATHER_HOURS
from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import PROCESSED
from pipeline.utils.time_utils import (
    format_utc_iso,
    is_valid_timezone,
    parse_iso_to_utc,
    utc_now,
)

logger = logging.getLogger(__name__)


def _check_coords(lat: Any, lon: Any) -> bool:
    return (
        isinstance(lat, (int, float))
        and isinstance(lon, (int, float))
        and -90.0 <= float(lat) <= 90.0
        and -180.0 <= float(lon) <= 180.0
    )


def _check_daily_row(
    row: dict[str, Any],
    *,
    date_field: str,
    valid_city_ids: set[str],
    require_historical_year: bool,
) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    cid = row.get("city_id")
    if not cid or cid not in valid_city_ids:
        errors.append("orphan_city_id")

    d_str = str(row.get(date_field) or "")
    if len(d_str) != 10 or not d_str.endswith("-12-25"):
        errors.append("invalid_christmas_date")
    elif require_historical_year:
        try:
            year = int(d_str[:4])
            if year not in HISTORICAL_YEARS:
                errors.append("unexpected_historical_year")
        except ValueError:
            errors.append("invalid_christmas_date")

    tmin = row.get("temp_min")
    tmax = row.get("temp_max")
    tmean = row.get("temp_mean")
    if tmin is None and tmax is None and tmean is None:
        warnings.append("missing_all_temperatures")
    if tmin is not None and tmax is not None and tmin > tmax:
        errors.append("temp_min_above_temp_max")
    if tmean is not None and tmin is not None and tmax is not None:
        if tmean < tmin - 0.1 or tmean > tmax + 0.1:
            if tmean < tmin - 0.5 or tmean > tmax + 0.5:
                errors.append("temp_mean_outside_range")
            else:
                warnings.append("temp_mean_minor_rounding_drift")

    snow = row.get("snowfall_sum")
    if snow is not None and snow < 0:
        errors.append("negative_snowfall")
    elif snow is None:
        warnings.append("missing_snowfall_preserved_null")

    precip = row.get("precipitation_sum")
    if precip is not None and precip < 0:
        errors.append("negative_precipitation")

    return errors, warnings


def validate(
    processed_data: Path,
    *,
    reference_now: datetime | None = None,
    stale_hours: int = STALE_WEATHER_HOURS,
) -> Path:
    """Validate cleaned cities, current, historical, and forecast datasets.

    Writes ``validated/`` staged files, ``rejected_rows.json``, and a
    machine-readable ``data_quality_report.json``.
    """
    base_dir = processed_data if processed_data.is_dir() else processed_data.parent
    now_utc = reference_now or utc_now()
    executed_at = format_utc_iso(now_utc)

    cities_payload = read_json(base_dir / "cities_clean.json")
    current_payload = read_json(base_dir / "current_weather_clean.json")
    hist_path = base_dir / "historical_weather_clean.json"
    fc_path = base_dir / "christmas_forecast_clean.json"

    hist_payload = read_json(hist_path) if hist_path.exists() else {"records": []}
    fc_payload = (
        read_json(fc_path)
        if fc_path.exists()
        else {"status": "unavailable", "records": []}
    )

    warnings: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    missing_values: dict[str, int] = {}

    def bump_missing(key: str) -> None:
        missing_values[key] = missing_values.get(key, 0) + 1

    # 1. Validate cities
    valid_cities: list[dict[str, Any]] = []
    seen_city_ids: set[str] = set()
    duplicate_cities = 0
    for city in cities_payload.get("cities", []):
        reasons: list[str] = []
        cid = city.get("city_id")
        if not cid or not city.get("city") or not city.get("country"):
            reasons.append("missing_required_city_field")
        if cid in seen_city_ids:
            duplicate_cities += 1
            reasons.append("duplicate_city_id")
        if not _check_coords(city.get("latitude"), city.get("longitude")):
            reasons.append("invalid_coordinates")
        if not is_valid_timezone(city.get("timezone")):
            reasons.append("invalid_timezone")
        if reasons:
            rejected.append({"dataset": "cities", "key": cid, "reasons": reasons})
            continue
        seen_city_ids.add(cid)
        valid_cities.append(city)

    # 2. Validate current weather
    valid_current: list[dict[str, Any]] = []
    seen_current_keys: set[tuple[str, str]] = set()
    duplicate_current = 0
    stale_current = 0
    for row in current_payload.get("records", []):
        reasons = []
        cid = row.get("city_id")
        obs = row.get("observed_at")
        if not cid or cid not in seen_city_ids:
            reasons.append("orphan_city_id")
        if not obs:
            reasons.append("missing_observed_at")
        key = (str(cid), str(obs))
        if key in seen_current_keys:
            duplicate_current += 1
            reasons.append("duplicate_weather_observation")
        if row.get("temperature") is None:
            bump_missing("current.temperature")
            warnings.append(
                {"dataset": "current", "city_id": cid, "warning": "missing_temperature"}
            )
        hum = row.get("humidity")
        if hum is not None and not (0.0 <= hum <= 100.0):
            reasons.append("humidity_out_of_range")
        if row.get("snowfall") is None:
            bump_missing("current.snowfall")
        elif row["snowfall"] < 0:
            reasons.append("negative_snowfall")
        if row.get("precipitation") is not None and row["precipitation"] < 0:
            reasons.append("negative_precipitation")
        if obs:
            try:
                age_hours = (
                    now_utc - parse_iso_to_utc(str(obs), tz_name="UTC")
                ).total_seconds() / 3600.0
                if age_hours > stale_hours:
                    stale_current += 1
                    warnings.append(
                        {
                            "dataset": "current",
                            "city_id": cid,
                            "warning": f"stale_observation_{age_hours:.1f}h",
                        }
                    )
            except Exception:
                reasons.append("invalid_observed_at")
        if reasons:
            rejected.append({"dataset": "current", "key": key, "reasons": reasons})
            continue
        seen_current_keys.add(key)
        valid_current.append(row)

    # 3. Validate historical Christmas observations
    valid_hist: list[dict[str, Any]] = []
    seen_hist_keys: set[tuple[str, str]] = set()
    duplicate_hist = 0
    for row in hist_payload.get("records", []):
        errs, warns = _check_daily_row(
            row,
            date_field="christmas_date",
            valid_city_ids=seen_city_ids,
            require_historical_year=True,
        )
        key = (str(row.get("city_id")), str(row.get("christmas_date")))
        if key in seen_hist_keys:
            duplicate_hist += 1
            errs.append("duplicate_christmas_observation")
        for field in (
            "temp_min",
            "temp_max",
            "temp_mean",
            "snowfall_sum",
            "precipitation_sum",
        ):
            if row.get(field) is None:
                bump_missing(f"historical.{field}")
        for w in warns:
            if w != "missing_snowfall_preserved_null":
                warnings.append({"dataset": "historical", "key": key, "warning": w})
        if errs:
            rejected.append({"dataset": "historical", "key": key, "reasons": errs})
            continue
        seen_hist_keys.add(key)
        valid_hist.append(row)

    # 4. Validate forecast observations
    valid_fc: list[dict[str, Any]] = []
    seen_fc_keys: set[tuple[str, str]] = set()
    duplicate_fc = 0
    for row in fc_payload.get("records", []):
        errs, warns = _check_daily_row(
            row,
            date_field="forecast_date",
            valid_city_ids=seen_city_ids,
            require_historical_year=False,
        )
        key = (str(row.get("city_id")), str(row.get("forecast_date")))
        if key in seen_fc_keys:
            duplicate_fc += 1
            errs.append("duplicate_forecast_observation")
        for field in ("temp_min", "temp_max", "temp_mean", "snowfall_sum"):
            if row.get(field) is None:
                bump_missing(f"forecast.{field}")
        for w in warns:
            if w != "missing_snowfall_preserved_null":
                warnings.append({"dataset": "forecast", "key": key, "warning": w})
        if errs:
            rejected.append({"dataset": "forecast", "key": key, "reasons": errs})
            continue
        seen_fc_keys.add(key)
        valid_fc.append(row)

    # Coverage calculations
    city_count = len(valid_cities)
    expected_hist_rows = city_count * len(HISTORICAL_YEARS)
    current_city_coverage = (
        round(len({r["city_id"] for r in valid_current}) / city_count * 100.0, 2)
        if city_count
        else 0.0
    )
    hist_coverage = (
        round(len(valid_hist) / expected_hist_rows * 100.0, 2)
        if expected_hist_rows
        else 0.0
    )
    fc_coverage = (
        round(len({r["city_id"] for r in valid_fc}) / city_count * 100.0, 2)
        if city_count and fc_payload.get("status") == "available"
        else None
    )

    if city_count > 0 and current_city_coverage < 80.0:
        warnings.append(
            {
                "dataset": "current",
                "warning": f"low_current_coverage_{current_city_coverage}pct",
            }
        )
    if expected_hist_rows > 0 and hist_coverage < 90.0:
        warnings.append(
            {
                "dataset": "historical",
                "warning": f"low_historical_coverage_{hist_coverage}pct",
            }
        )

    rows_received = (
        len(cities_payload.get("cities", []))
        + len(current_payload.get("records", []))
        + len(hist_payload.get("records", []))
        + len(fc_payload.get("records", []))
    )
    rows_accepted = (
        len(valid_cities) + len(valid_current) + len(valid_hist) + len(valid_fc)
    )
    rows_rejected = len(rejected)

    failed_cities = sorted(
        {
            f.get("city_id")
            for f in (
                current_payload.get("failed_cities", [])
                + hist_payload.get("failed_entries", [])
                + fc_payload.get("failed_cities", [])
            )
            if isinstance(f, dict) and f.get("city_id")
        }
    )

    status = "passed" if rows_rejected == 0 else "passed_with_rejections"
    if city_count < 30:
        status = "failed"
        warnings.append(
            {
                "dataset": "cities",
                "warning": f"below_mvp_city_threshold ({city_count} < 30)",
            }
        )

    report = {
        "executed_at": executed_at,
        "status": status,
        "rows_received": rows_received,
        "rows_accepted": rows_accepted,
        "rows_rejected": rows_rejected,
        "duplicate_counts": {
            "cities": duplicate_cities,
            "current": duplicate_current,
            "historical": duplicate_hist,
            "forecast": duplicate_fc,
        },
        "missing_values": dict(sorted(missing_values.items())),
        "stale_current_records": stale_current,
        "failed_cities": failed_cities,
        "coverage": {
            "valid_city_count": city_count,
            "current_cities_covered": len({r["city_id"] for r in valid_current}),
            "current_coverage_pct": current_city_coverage,
            "historical_expected_rows": expected_hist_rows,
            "historical_actual_rows": len(valid_hist),
            "historical_coverage_pct": hist_coverage,
            "forecast_status": fc_payload.get("status", "unavailable"),
            "forecast_target_date": fc_payload.get("target_date"),
            "forecast_cities_covered": len({r["city_id"] for r in valid_fc}),
            "forecast_coverage_pct": fc_coverage,
        },
        "dataset_breakdown": {
            "cities": {
                "received": len(cities_payload.get("cities", [])),
                "accepted": len(valid_cities),
                "rejected": sum(1 for r in rejected if r["dataset"] == "cities"),
            },
            "current": {
                "received": len(current_payload.get("records", [])),
                "accepted": len(valid_current),
                "rejected": sum(1 for r in rejected if r["dataset"] == "current"),
            },
            "historical": {
                "received": len(hist_payload.get("records", [])),
                "accepted": len(valid_hist),
                "rejected": sum(1 for r in rejected if r["dataset"] == "historical"),
            },
            "forecast": {
                "received": len(fc_payload.get("records", [])),
                "accepted": len(valid_fc),
                "rejected": sum(1 for r in rejected if r["dataset"] == "forecast"),
            },
        },
        "warning_count": len(warnings),
        "warnings": warnings[:100],
    }

    staged_dir = (
        base_dir / "validated" if processed_data.is_dir() else (PROCESSED / "validated")
    )
    write_json_atomic(staged_dir / "cities.json", {"cities": valid_cities})
    write_json_atomic(
        staged_dir / "current_weather.json",
        {
            "retrieved_at": current_payload.get("retrieved_at"),
            "records": valid_current,
        },
    )
    write_json_atomic(staged_dir / "historical_weather.json", {"records": valid_hist})
    write_json_atomic(
        staged_dir / "christmas_forecast.json",
        {
            "status": fc_payload.get("status", "unavailable"),
            "target_date": fc_payload.get("target_date"),
            "retrieved_at": fc_payload.get("retrieved_at"),
            "days_until_target": fc_payload.get("days_until_target"),
            "max_horizon_days": fc_payload.get("max_horizon_days"),
            "records": valid_fc,
        },
    )
    write_json_atomic(staged_dir / "rejected_rows.json", {"rejected": rejected})
    report_path = write_json_atomic(staged_dir / "data_quality_report.json", report)
    logger.info(
        "Quality check %s: accepted=%d, rejected=%d, warnings=%d, current=%.1f%%, hist=%.1f%%",
        status,
        rows_accepted,
        rows_rejected,
        len(warnings),
        current_city_coverage,
        hist_coverage,
    )
    return report_path
