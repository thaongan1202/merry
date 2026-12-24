"""Phase 4A: Clean and normalize resolved city dimension records."""

from __future__ import annotations

import logging
import unicodedata
from pathlib import Path
from typing import Any

from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import PROCESSED
from pipeline.utils.time_utils import is_valid_timezone

logger = logging.getLogger(__name__)


def _clean_str(value: Any) -> str | None:
    if value is None:
        return None
    text = unicodedata.normalize("NFC", str(value)).strip()
    return text or None


def _clean_float(value: Any, decimals: int = 5) -> float | None:
    if value is None or value == "":
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if num == 0.0:
        return 0.0
    return round(num, decimals)


def clean_city_record(raw: dict[str, Any]) -> dict[str, Any]:
    """Normalize a single geocoded city record into the canonical dim_city schema."""
    city_id = (_clean_str(raw.get("city_id")) or "").lower()
    country_code = (_clean_str(raw.get("country_code")) or "").upper()
    tz = _clean_str(raw.get("timezone")) or ""
    pop_raw = raw.get("population")
    population = (
        int(pop_raw) if isinstance(pop_raw, (int, float)) and pop_raw >= 0 else None
    )

    return {
        "city_id": city_id,
        "city": _clean_str(raw.get("city")) or "",
        "country": _clean_str(raw.get("country")) or "",
        "country_code": country_code,
        "continent": _clean_str(raw.get("continent")),
        "category": _clean_str(raw.get("category")) or "global_capital",
        "latitude": _clean_float(raw.get("latitude"), 5),
        "longitude": _clean_float(raw.get("longitude"), 5),
        "elevation": _clean_float(raw.get("elevation"), 1),
        "timezone": tz,
        "population": population,
        "source": _clean_str(raw.get("source")) or "curated",
        "source_url": _clean_str(raw.get("source_url")) or "curated://merrymetrics",
        "geocoding_status": _clean_str(raw.get("geocoding_status")) or "verified",
        "geocoding_override_reason": _clean_str(raw.get("geocoding_override_reason")),
        "timezone_valid": is_valid_timezone(tz),
    }


def clean_cities(
    raw_cities: Path,
    *,
    output_path: Path | None = None,
) -> Path:
    """Clean, normalize, and deduplicate resolved city records."""
    payload = read_json(raw_cities)
    raw_records = (
        payload.get("cities", payload) if isinstance(payload, dict) else payload
    )

    deduped: dict[str, dict[str, Any]] = {}
    duplicates_removed = 0
    for rec in raw_records:
        cleaned = clean_city_record(rec)
        cid = cleaned["city_id"]
        if not cid:
            continue
        if cid in deduped:
            duplicates_removed += 1
            continue
        deduped[cid] = cleaned

    records = [deduped[k] for k in sorted(deduped)]
    out_path = output_path or (PROCESSED / "cities_clean.json")
    write_json_atomic(
        out_path,
        {
            "source_file": str(raw_cities.name),
            "raw_count": len(raw_records),
            "clean_count": len(records),
            "duplicates_removed": duplicates_removed,
            "cities": records,
        },
    )
    logger.info(
        "Cleaned %d city records (%d duplicates removed) -> %s",
        len(records),
        duplicates_removed,
        out_path,
    )
    return out_path
