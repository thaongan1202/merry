"""Phase 3B: Fetch historical December 25 weather from Open-Meteo Archive API."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from pipeline.utils.constants import (
    API_BATCH_SIZE,
    HISTORICAL_YEARS,
    OPEN_METEO_ARCHIVE_URL,
)
from pipeline.utils.http import HttpClient
from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import RAW
from pipeline.utils.time_utils import format_utc_iso, utc_now

logger = logging.getLogger(__name__)

DAILY_HISTORICAL_VARIABLES = (
    "temperature_2m_max,temperature_2m_min,temperature_2m_mean,"
    "snowfall_sum,precipitation_sum,weather_code"
)


def _load_cities(locations: Path) -> list[dict[str, Any]]:
    data = read_json(locations)
    return list(data.get("cities", [])) if isinstance(data, dict) else list(data)


def fetch_historical(
    locations: Path,
    year: int,
    *,
    output_dir: Path | None = None,
    http_client: HttpClient | None = None,
    batch_size: int = API_BATCH_SIZE,
    force: bool = False,
) -> Path:
    """Fetch December 25 historical observations for one year across cities."""
    if not isinstance(year, int):
        raise ValueError(f"Year must be an integer, got {year!r}")

    cities = _load_cities(locations)
    if not cities:
        raise ValueError(
            "Cannot fetch historical weather: no verified cities supplied."
        )

    hist_dir = output_dir or (RAW / "historical")
    out_path = hist_dir / f"christmas_{year}.json"
    target_date = f"{year}-12-25"

    existing_by_city: dict[str, dict[str, Any]] = {}
    if out_path.exists() and not force:
        try:
            existing = read_json(out_path)
            for rec in existing.get("records", []):
                if rec.get("city_id") and rec.get("daily"):
                    existing_by_city[rec["city_id"]] = rec
        except Exception as exc:
            logger.warning("Ignoring unreadable cached file %s: %s", out_path, exc)

    missing_cities = (
        cities if force else [c for c in cities if c["city_id"] not in existing_by_city]
    )

    if not missing_cities:
        logger.info(
            "Historical %d already cached for all %d cities; skipping API calls.",
            year,
            len(cities),
        )
        return out_path

    retrieved_at = format_utc_iso(utc_now())
    own_client = http_client is None
    client = http_client or HttpClient(min_interval=0.3)
    failed_cities: list[dict[str, str]] = []
    batches = [
        missing_cities[i : i + batch_size]
        for i in range(0, len(missing_cities), batch_size)
    ]

    try:
        for batch_idx, batch in enumerate(batches, start=1):
            params = {
                "latitude": ",".join(f"{c['latitude']:.5f}" for c in batch),
                "longitude": ",".join(f"{c['longitude']:.5f}" for c in batch),
                "start_date": target_date,
                "end_date": target_date,
                "daily": DAILY_HISTORICAL_VARIABLES,
                "timezone": "auto",
            }
            logger.info(
                "Fetching historical Dec 25 %d batch %d/%d (%d cities)",
                year,
                batch_idx,
                len(batches),
                len(batch),
            )
            try:
                payload = client.get_json(OPEN_METEO_ARCHIVE_URL, params=params)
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
                                "reason": "missing_daily_archive",
                            }
                        )
                        continue
                    existing_by_city[city["city_id"]] = {
                        "city_id": city["city_id"],
                        "timezone": city["timezone"],
                        "api_timezone": item.get("timezone"),
                        "api_latitude": item.get("latitude"),
                        "api_longitude": item.get("longitude"),
                        "daily_units": item.get("daily_units"),
                        "daily": daily,
                        "retrieved_at": retrieved_at,
                    }
            except Exception as exc:
                logger.warning(
                    "Historical %d batch %d failed: %s", year, batch_idx, exc
                )
                for city in batch:
                    failed_cities.append(
                        {"city_id": city["city_id"], "reason": str(exc)[:200]}
                    )
    finally:
        if own_client:
            client.close()

    if not existing_by_city and out_path.exists():
        logger.error("No new historical data for %d; preserving %s", year, out_path)
        return out_path

    ordered = [existing_by_city[k] for k in sorted(existing_by_city)]
    write_json_atomic(
        out_path,
        {
            "source_url": OPEN_METEO_ARCHIVE_URL,
            "year": year,
            "target_date": target_date,
            "retrieved_at": retrieved_at,
            "requested_count": len(cities),
            "received_count": len(ordered),
            "failed_count": len(failed_cities),
            "failed_cities": failed_cities,
            "records": ordered,
        },
    )
    logger.info(
        "Historical %d complete: %d/%d cities cached (failed=%d)",
        year,
        len(ordered),
        len(cities),
        len(failed_cities),
    )
    return out_path


def fetch_historical_range(
    locations: Path,
    years: tuple[int, ...] = HISTORICAL_YEARS,
    *,
    output_dir: Path | None = None,
    http_client: HttpClient | None = None,
    force: bool = False,
) -> list[Path]:
    """Fetch historical December 25 weather for a sequence of years."""
    own_client = http_client is None
    client = http_client or HttpClient(min_interval=0.3)
    paths: list[Path] = []
    try:
        for year in years:
            paths.append(
                fetch_historical(
                    locations,
                    year,
                    output_dir=output_dir,
                    http_client=client,
                    force=force,
                )
            )
    finally:
        if own_client:
            client.close()
    return paths
