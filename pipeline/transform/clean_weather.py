"""Phase 4B: Normalize current, historical, and forecast weather payloads."""

from __future__ import annotations

import logging
import math
from pathlib import Path
from typing import Any

from pipeline.utils.constants import weather_code_label
from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import PROCESSED, RAW
from pipeline.utils.time_utils import format_utc_iso, parse_iso_to_utc

logger = logging.getLogger(__name__)


def _to_float(value: Any, decimals: int = 2) -> float | None:
    """Convert numeric input to rounded float, preserving None/missing."""
    if value is None or value == "":
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(num) or math.isinf(num):
        return None
    return 0.0 if num == 0.0 else round(num, decimals)


def _to_int(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        num = int(round(float(value)))
    except (TypeError, ValueError):
        return None
    return num


def _convert_temperature(value: float | None, unit: str | None) -> float | None:
    if value is None:
        return None
    if unit and "f" in unit.lower():
        return round((value - 32.0) * 5.0 / 9.0, 2)
    return value


def _convert_wind(value: float | None, unit: str | None) -> float | None:
    if value is None:
        return None
    u = (unit or "").lower()
    if u in {"m/s", "ms"}:
        return round(value * 3.6, 2)
    if u == "mph":
        return round(value * 1.60934, 2)
    if u in {"kn", "kt", "knots"}:
        return round(value * 1.852, 2)
    return value


def _convert_snowfall(value: float | None, unit: str | None) -> float | None:
    if value is None:
        return None
    u = (unit or "").lower()
    if "inch" in u or u == "in":
        return round(value * 2.54, 2)
    if u == "mm":
        return round(value / 10.0, 2)
    return value


def _convert_precip(value: float | None, unit: str | None) -> float | None:
    if value is None:
        return None
    u = (unit or "").lower()
    if "inch" in u or u == "in":
        return round(value * 25.4, 2)
    if u == "cm":
        return round(value * 10.0, 2)
    return value


def normalize_current_record(raw: dict[str, Any]) -> dict[str, Any] | None:
    """Normalize one raw current weather record to canonical UTC + SI/metric units."""
    city_id = str(raw.get("city_id") or "").strip().lower()
    cur = raw.get("current") or {}
    units = raw.get("current_units") or {}
    raw_time = cur.get("time")
    if not city_id or not raw_time:
        return None

    # Current batches are requested with timezone=UTC.
    try:
        observed_dt = parse_iso_to_utc(str(raw_time), tz_name="UTC")
        observed_at = format_utc_iso(observed_dt)
    except Exception:
        return None

    retrieved_raw = raw.get("retrieved_at")
    retrieved_at = (
        format_utc_iso(parse_iso_to_utc(str(retrieved_raw), tz_name="UTC"))
        if retrieved_raw
        else observed_at
    )

    temp = _convert_temperature(
        _to_float(cur.get("temperature_2m")), units.get("temperature_2m")
    )
    apparent = _convert_temperature(
        _to_float(cur.get("apparent_temperature")), units.get("apparent_temperature")
    )
    humidity = _to_float(cur.get("relative_humidity_2m"), 1)
    wind = _convert_wind(
        _to_float(cur.get("wind_speed_10m")), units.get("wind_speed_10m")
    )
    snowfall = _convert_snowfall(_to_float(cur.get("snowfall")), units.get("snowfall"))
    precipitation = _convert_precip(
        _to_float(cur.get("precipitation")), units.get("precipitation")
    )
    code = _to_int(cur.get("weather_code"))

    return {
        "city_id": city_id,
        "observed_at": observed_at,
        "retrieved_at": retrieved_at,
        "timezone": str(raw.get("timezone") or ""),
        "interval_seconds": _to_int(cur.get("interval")),
        "temperature": temp,
        "apparent_temperature": apparent,
        "humidity": humidity,
        "wind_speed": wind,
        "snowfall": snowfall,
        "precipitation": precipitation,
        "weather_code": code,
        "weather_description": weather_code_label(code),
    }


def normalize_daily_record(
    raw: dict[str, Any], *, date_field: str
) -> list[dict[str, Any]]:
    """Normalize a raw daily block (historical or forecast) into flat row dicts."""
    city_id = str(raw.get("city_id") or "").strip().lower()
    daily = raw.get("daily") or {}
    units = raw.get("daily_units") or {}
    dates = daily.get("time") or []
    if not city_id or not dates:
        return []

    retrieved_raw = raw.get("retrieved_at")
    retrieved_at = (
        format_utc_iso(parse_iso_to_utc(str(retrieved_raw), tz_name="UTC"))
        if retrieved_raw
        else None
    )

    rows: list[dict[str, Any]] = []
    for idx, d in enumerate(dates):
        if not d:
            continue

        def pick(key: str) -> Any:
            arr = daily.get(key)
            if isinstance(arr, list) and idx < len(arr):
                return arr[idx]
            return None

        temp_min = _convert_temperature(
            _to_float(pick("temperature_2m_min")), units.get("temperature_2m_min")
        )
        temp_max = _convert_temperature(
            _to_float(pick("temperature_2m_max")), units.get("temperature_2m_max")
        )
        temp_mean = _convert_temperature(
            _to_float(pick("temperature_2m_mean")), units.get("temperature_2m_mean")
        )
        snowfall_sum = _convert_snowfall(
            _to_float(pick("snowfall_sum")), units.get("snowfall_sum")
        )
        precip_sum = _convert_precip(
            _to_float(pick("precipitation_sum")), units.get("precipitation_sum")
        )
        code = _to_int(pick("weather_code"))

        date_str = str(d)[:10]
        year_val = (
            int(date_str[:4]) if len(date_str) >= 4 and date_str[:4].isdigit() else None
        )
        rows.append(
            {
                "city_id": city_id,
                date_field: date_str,
                "year": year_val,
                "timezone": str(raw.get("timezone") or raw.get("api_timezone") or ""),
                "temp_min": temp_min,
                "temp_max": temp_max,
                "temp_mean": temp_mean,
                "snowfall_sum": snowfall_sum,
                "precipitation_sum": precip_sum,
                "weather_code": code,
                "weather_description": weather_code_label(code),
                "retrieved_at": retrieved_at,
            }
        )
    return rows


def clean_weather(
    raw_weather: Path,
    *,
    historical_dir: Path | None = None,
    forecast_file: Path | None = None,
    output_dir: Path | None = None,
) -> Path:
    """Normalize current weather (and historical/forecast artifacts when present)."""
    out_dir = output_dir or PROCESSED
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Current weather
    cur_payload = read_json(raw_weather)
    current_rows: list[dict[str, Any]] = []
    malformed_current = 0
    for rec in cur_payload.get("records", []):
        norm = normalize_current_record(rec)
        if norm is None:
            malformed_current += 1
        else:
            current_rows.append(norm)
    current_rows.sort(key=lambda r: (r["city_id"], r["observed_at"]))

    current_out = out_dir / "current_weather_clean.json"
    write_json_atomic(
        current_out,
        {
            "retrieved_at": cur_payload.get("retrieved_at"),
            "requested_count": cur_payload.get("requested_count", len(current_rows)),
            "failed_cities": cur_payload.get("failed_cities", []),
            "malformed_dropped": malformed_current,
            "records": current_rows,
        },
    )

    # 2. Historical December 25 weather
    hist_dir = historical_dir if historical_dir is not None else (RAW / "historical")
    hist_rows: list[dict[str, Any]] = []
    hist_failed: list[dict[str, Any]] = []
    if hist_dir.exists():
        for hist_path in sorted(hist_dir.glob("christmas_*.json")):
            payload = read_json(hist_path)
            for fail in payload.get("failed_cities", []):
                hist_failed.append({"year": payload.get("year"), **fail})
            for rec in payload.get("records", []):
                hist_rows.extend(
                    normalize_daily_record(rec, date_field="christmas_date")
                )
    hist_rows.sort(key=lambda r: (r["city_id"], r["christmas_date"]))
    hist_out = out_dir / "historical_weather_clean.json"
    write_json_atomic(
        hist_out,
        {
            "record_count": len(hist_rows),
            "failed_entries": hist_failed,
            "records": hist_rows,
        },
    )

    # 3. Christmas forecast
    fc_path = (
        forecast_file
        if forecast_file is not None
        else (RAW / "forecast" / "christmas_forecast_raw.json")
    )
    fc_rows: list[dict[str, Any]] = []
    fc_meta: dict[str, Any] = {
        "status": "unavailable",
        "target_date": None,
        "retrieved_at": None,
        "days_until_target": None,
        "failed_cities": [],
    }
    if fc_path.exists():
        fc_payload = read_json(fc_path)
        fc_meta = {
            "status": fc_payload.get("status", "unavailable"),
            "target_date": fc_payload.get("target_date"),
            "retrieved_at": fc_payload.get("retrieved_at"),
            "days_until_target": fc_payload.get("days_until_target"),
            "max_horizon_days": fc_payload.get("max_horizon_days"),
            "failed_cities": fc_payload.get("failed_cities", []),
        }
        for rec in fc_payload.get("records", []):
            fc_rows.extend(normalize_daily_record(rec, date_field="forecast_date"))
    fc_rows.sort(key=lambda r: (r["city_id"], r["forecast_date"]))
    fc_out = out_dir / "christmas_forecast_clean.json"
    write_json_atomic(
        fc_out,
        {
            **fc_meta,
            "record_count": len(fc_rows),
            "records": fc_rows,
        },
    )

    logger.info(
        "Transformed weather: current=%d, historical=%d, forecast=%d (%s)",
        len(current_rows),
        len(hist_rows),
        len(fc_rows),
        fc_meta["status"],
    )
    return out_dir
