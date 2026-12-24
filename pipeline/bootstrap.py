"""Fresh-runner bootstrap from versioned static JSON datasets.

GitHub Actions runners are ephemeral and do not keep local DuckDB files or
gitignored data/raw caches. This module seeds processed/raw caches from the
committed frontend/public/data/*.json files so an incremental weather update
works cleanly from a brand-new clone without losing historical data.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from pathlib import Path
from typing import Any

from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import PROCESSED, PUBLIC, RAW

logger = logging.getLogger(__name__)


def bootstrap_from_public(
    *,
    public_dir: Path = PUBLIC,
    raw_dir: Path = RAW,
    processed_dir: Path = PROCESSED,
) -> dict[str, int]:
    """Seed local geocoding and historical caches from published static JSON."""
    cities_path = public_dir / "cities.json"
    hist_path = public_dir / "historical_weather.json"
    seeded = {"cities": 0, "historical_records": 0, "historical_years": 0}

    if cities_path.exists():
        data = read_json(cities_path)
        cities = data.get("cities", [])
        if cities:
            write_json_atomic(
                raw_dir / "geocoding" / "resolved_cities.json",
                {
                    "resolved_at": data.get("generated_at"),
                    "requested_count": len(cities),
                    "verified_count": len(cities),
                    "failed_count": 0,
                    "cache_hits": len(cities),
                    "api_lookups": 0,
                    "failed_cities": [],
                    "cities": cities,
                },
            )
            write_json_atomic(
                processed_dir / "geocoding_cache.json",
                {
                    "updated_at": data.get("generated_at"),
                    "entries": {c["city_id"]: c for c in cities if c.get("city_id")},
                },
            )
            seeded["cities"] = len(cities)

    if hist_path.exists():
        hist_data = read_json(hist_path)
        records = hist_data.get("records", [])
        if records:
            write_json_atomic(
                processed_dir / "historical_weather_clean.json",
                {
                    "record_count": len(records),
                    "failed_entries": [],
                    "records": records,
                },
            )
            by_year: dict[int, list[dict[str, Any]]] = defaultdict(list)
            for rec in records:
                year = rec.get("year")
                if year is not None:
                    by_year[int(year)].append(
                        {
                            "city_id": rec["city_id"],
                            "timezone": "",
                            "daily_units": {
                                "temperature_2m_min": "°C",
                                "temperature_2m_max": "°C",
                                "temperature_2m_mean": "°C",
                                "snowfall_sum": "cm",
                                "precipitation_sum": "mm",
                                "weather_code": "wmo code",
                            },
                            "daily": {
                                "time": [rec["christmas_date"]],
                                "temperature_2m_min": [rec.get("temp_min")],
                                "temperature_2m_max": [rec.get("temp_max")],
                                "temperature_2m_mean": [rec.get("temp_mean")],
                                "snowfall_sum": [rec.get("snowfall_sum")],
                                "precipitation_sum": [rec.get("precipitation_sum")],
                                "weather_code": [rec.get("weather_code")],
                            },
                            "retrieved_at": rec.get("retrieved_at"),
                        }
                    )
            for year, year_recs in sorted(by_year.items()):
                write_json_atomic(
                    raw_dir / "historical" / f"christmas_{year}.json",
                    {
                        "source_url": "bootstrap://public/historical_weather.json",
                        "year": year,
                        "target_date": f"{year}-12-25",
                        "retrieved_at": hist_data.get("generated_at"),
                        "requested_count": seeded["cities"] or len(year_recs),
                        "received_count": len(year_recs),
                        "failed_count": 0,
                        "failed_cities": [],
                        "records": year_recs,
                    },
                )
            seeded["historical_records"] = len(records)
            seeded["historical_years"] = len(by_year)

    logger.info(
        "Bootstrap complete: %d cities, %d historical rows across %d years",
        seeded["cities"],
        seeded["historical_records"],
        seeded["historical_years"],
    )
    return seeded
