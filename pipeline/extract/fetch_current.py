"""Phase 3A: Fetch current weather observations from Open-Meteo Forecast API."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from pipeline.utils.constants import API_BATCH_SIZE, OPEN_METEO_FORECAST_URL
from pipeline.utils.http import HttpClient
from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import RAW
from pipeline.utils.time_utils import format_utc_iso, utc_now

logger = logging.getLogger(__name__)

CURRENT_VARIABLES = (
    "temperature_2m,apparent_temperature,relative_humidity_2m,"
    "weather_code,wind_speed_10m,snowfall,precipitation"
)


def _load_cities(locations: Path) -> list[dict[str, Any]]:
    data = read_json(locations)
    if isinstance(data, dict):
        return list(data.get("cities", []))
    if isinstance(data, list):
        return list(data)
    raise ValueError(f"Unexpected city list format in {locations}")


def _chunk(items: list[dict[str, Any]], size: int) -> list[list[dict[str, Any]]]:
    return [items[i : i + size] for i in range(0, len(items), max(1, size))]


def fetch_current(
    locations: Path,
    *,
    output_path: Path | None = None,
    http_client: HttpClient | None = None,
    batch_size: int = API_BATCH_SIZE,
) -> Path:
    """Fetch current weather for all verified cities using batched UTC requests."""
    cities = _load_cities(locations)
    if not cities:
        raise ValueError("Cannot fetch current weather: no verified cities supplied.")

    out_path = output_path or (RAW / "current" / "current_weather_raw.json")
    retrieved_at = format_utc_iso(utc_now())

    own_client = http_client is None
    client = http_client or HttpClient(min_interval=0.25)

    records: list[dict[str, Any]] = []
    failed_cities: list[dict[str, str]] = []
    batches = _chunk(cities, batch_size)

    try:
        for batch_idx, batch in enumerate(batches, start=1):
            params = {
                "latitude": ",".join(f"{c['latitude']:.5f}" for c in batch),
                "longitude": ",".join(f"{c['longitude']:.5f}" for c in batch),
                "current": CURRENT_VARIABLES,
                "timezone": "UTC",
            }
            logger.info(
                "Fetching current weather batch %d/%d (%d cities)",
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
                    if not isinstance(item, dict) or "current" not in item:
                        failed_cities.append(
                            {
                                "city_id": city["city_id"],
                                "reason": "missing_current_block",
                            }
                        )
                        continue
                    records.append(
                        {
                            "city_id": city["city_id"],
                            "timezone": city["timezone"],
                            "api_latitude": item.get("latitude"),
                            "api_longitude": item.get("longitude"),
                            "current_units": item.get("current_units"),
                            "current": item.get("current"),
                            "retrieved_at": retrieved_at,
                        }
                    )
            except Exception as exc:
                logger.warning("Current weather batch %d failed: %s", batch_idx, exc)
                for city in batch:
                    failed_cities.append(
                        {"city_id": city["city_id"], "reason": str(exc)[:200]}
                    )
    finally:
        if own_client:
            client.close()

    if not records and out_path.exists():
        logger.error(
            "All current weather batches failed; preserving existing raw file %s",
            out_path,
        )
        return out_path

    if not records:
        raise RuntimeError(
            "Failed to fetch current weather for all cities and no cached data exists."
        )

    write_json_atomic(
        out_path,
        {
            "source_url": OPEN_METEO_FORECAST_URL,
            "retrieved_at": retrieved_at,
            "requested_count": len(cities),
            "received_count": len(records),
            "failed_count": len(failed_cities),
            "failed_cities": failed_cities,
            "records": records,
        },
    )
    logger.info(
        "Fetched current weather for %d/%d cities (failed=%d)",
        len(records),
        len(cities),
        len(failed_cities),
    )
    return out_path
