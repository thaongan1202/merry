"""Phase 3C: Fetch December 25 weather forecast when within Open-Meteo horizon."""

from __future__ import annotations

import logging
from datetime import date, datetime
from pathlib import Path
from typing import Any

from pipeline.utils.constants import API_BATCH_SIZE, OPEN_METEO_FORECAST_URL
from pipeline.utils.http import HttpClient
from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import RAW
from pipeline.utils.time_utils import christmas_target_date, format_utc_iso, utc_now

logger = logging.getLogger(__name__)

DAILY_FORECAST_VARIABLES = (
    "temperature_2m_max,temperature_2m_min,temperature_2m_mean,"
    "snowfall_sum,precipitation_sum,weather_code"
)
# Open-Meteo free Forecast API supports up to 16 forecast days (today + 15).
MAX_FORECAST_HORIZON_DAYS = 15


def _load_cities(locations: Path) -> list[dict[str, Any]]:
    data = read_json(locations)
    return list(data.get("cities", [])) if isinstance(data, dict) else list(data)


def fetch_forecast(
    locations: Path,
    *,
    output_path: Path | None = None,
    reference_now: datetime | None = None,
    http_client: HttpClient | None = None,
    batch_size: int = API_BATCH_SIZE,
) -> Path:
    """Fetch upcoming December 25 forecast if inside provider's forecast horizon."""
    cities = _load_cities(locations)
    now_utc = reference_now or utc_now()
    retrieved_at = format_utc_iso(now_utc)
    target_date: date = christmas_target_date(now_utc)
    days_ahead = (target_date - now_utc.date()).days

    out_path = output_path or (RAW / "forecast" / "christmas_forecast_raw.json")

    if days_ahead < 0 or days_ahead > MAX_FORECAST_HORIZON_DAYS:
        logger.info(
            "Christmas %s is %d days away (outside %d-day forecast horizon). "
            "Writing explicit unavailable state.",
            target_date.isoformat(),
            days_ahead,
            MAX_FORECAST_HORIZON_DAYS,
        )
        write_json_atomic(
            out_path,
            {
                "source_url": OPEN_METEO_FORECAST_URL,
                "retrieved_at": retrieved_at,
                "target_date": target_date.isoformat(),
                "status": "outside_horizon",
                "days_until_target": days_ahead,
                "max_horizon_days": MAX_FORECAST_HORIZON_DAYS,
                "requested_count": len(cities),
                "received_count": 0,
                "failed_count": 0,
                "failed_cities": [],
                "records": [],
            },
        )
        return out_path

    own_client = http_client is None
    client = http_client or HttpClient(min_interval=0.25)
    records: list[dict[str, Any]] = []
    failed_cities: list[dict[str, str]] = []
    batches = [cities[i : i + batch_size] for i in range(0, len(cities), batch_size)]

    try:
        for batch_idx, batch in enumerate(batches, start=1):
            params = {
                "latitude": ",".join(f"{c['latitude']:.5f}" for c in batch),
                "longitude": ",".join(f"{c['longitude']:.5f}" for c in batch),
                "start_date": target_date.isoformat(),
                "end_date": target_date.isoformat(),
                "daily": DAILY_FORECAST_VARIABLES,
                "timezone": "auto",
            }
            logger.info(
                "Fetching Dec 25 forecast (%s) batch %d/%d (%d cities)",
                target_date.isoformat(),
                batch_idx,
                len(batches),
                len(batch),
            )
            try:
                payload = client.get_json(OPEN_METEO_FORECAST_URL, params=params)
                items = payload if isinstance(payload, list) else [payload]
                if len(items) != len(batch):
                    raise ValueError(
                        f"Batch length mismatch: requested {len(batch)}, received {len(items)}"
                    )
                for city, item in zip(batch, items):
                    daily = item.get("daily") if isinstance(item, dict) else None
                    if not isinstance(daily, dict) or not daily.get("time"):
                        failed_cities.append(
                            {
                                "city_id": city["city_id"],
                                "reason": "missing_daily_forecast",
                            }
                        )
                        continue
                    records.append(
                        {
                            "city_id": city["city_id"],
                            "timezone": city["timezone"],
                            "api_timezone": item.get("timezone"),
                            "daily_units": item.get("daily_units"),
                            "daily": daily,
                            "retrieved_at": retrieved_at,
                        }
                    )
            except Exception as exc:
                logger.warning("Forecast batch %d failed: %s", batch_idx, exc)
                for city in batch:
                    failed_cities.append(
                        {"city_id": city["city_id"], "reason": str(exc)[:200]}
                    )
    finally:
        if own_client:
            client.close()

    if not records and out_path.exists():
        logger.error(
            "Forecast fetch failed for all cities; preserving existing file %s",
            out_path,
        )
        return out_path

    status = "available" if records else "unavailable"
    write_json_atomic(
        out_path,
        {
            "source_url": OPEN_METEO_FORECAST_URL,
            "retrieved_at": retrieved_at,
            "target_date": target_date.isoformat(),
            "status": status,
            "days_until_target": days_ahead,
            "max_horizon_days": MAX_FORECAST_HORIZON_DAYS,
            "requested_count": len(cities),
            "received_count": len(records),
            "failed_count": len(failed_cities),
            "failed_cities": failed_cities,
            "records": records,
        },
    )
    logger.info(
        "Fetched Dec 25 (%s) forecast for %d/%d cities (failed=%d)",
        target_date.isoformat(),
        len(records),
        len(cities),
        len(failed_cities),
    )
    return out_path
