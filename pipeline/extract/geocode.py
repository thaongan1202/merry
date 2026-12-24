"""Phase 2: Resolve city candidates via Open-Meteo Geocoding API with disambiguation."""

from __future__ import annotations

import logging
import math
from pathlib import Path
from typing import Any

from pipeline.utils.constants import (
    GEOCODING_OVERRIDES,
    OPEN_METEO_GEOCODING_URL,
)
from pipeline.utils.http import HttpClient
from pipeline.utils.ids import make_city_id, normalize_text
from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import PROCESSED, PUBLIC, RAW
from pipeline.utils.time_utils import format_utc_iso, is_valid_timezone, utc_now

logger = logging.getLogger(__name__)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometers between two lat/lon points."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def score_geocoding_candidate(
    spec: dict[str, Any],
    result: dict[str, Any],
    override: dict[str, Any] | None = None,
) -> float:
    """Score a single Open-Meteo geocoding result for disambiguation."""
    score = 0.0
    expected_cc = str(spec.get("country_code", "")).upper()
    if override and override.get("country_code"):
        expected_cc = str(override["country_code"]).upper()

    result_cc = str(result.get("country_code", "")).upper()
    if expected_cc and result_cc == expected_cc:
        score += 50.0
    elif expected_cc and result_cc and result_cc != expected_cc:
        score -= 100.0
    elif not expected_cc:
        # Match by normalized country name when ISO code isn't known upfront (world capitals)
        exp_country = normalize_text(str(spec.get("country", "")))
        res_country = normalize_text(str(result.get("country", "")))
        if exp_country and res_country:
            if exp_country == res_country:
                score += 55.0
            elif exp_country in res_country or res_country in exp_country:
                score += 32.0
            else:
                # Check common Wikipedia vs GeoNames country naming differences
                aliases = {
                    "ivory coast": "cote d ivoire",
                    "cote d ivoire": "ivory coast",
                    "czech republic": "czechia",
                    "cape verde": "cabo verde",
                    "burma": "myanmar",
                    "east timor": "timor leste",
                    "swaziland": "eswatini",
                    "vatican city": "vatican",
                    "democratic republic of the congo": "democratic republic of congo",
                    "republic of the congo": "congo",
                    "gambia the": "the gambia",
                    "gambia": "the gambia",
                    "turkey": "turkiye",
                    "united states virgin islands": "u s virgin islands",
                }
                alias_exp = aliases.get(exp_country, "")
                if alias_exp and (alias_exp in res_country or res_country in alias_exp):
                    score += 42.0
                else:
                    score -= 60.0

    # Feature code preference (capital > regional seat > populated place).
    fcode = str(result.get("feature_code") or "")
    if override and override.get("required_feature_code"):
        if fcode == override["required_feature_code"]:
            score += 40.0
        else:
            score -= 50.0
    elif fcode == "PPLC":
        score += 20.0
    elif fcode.startswith("PPLA"):
        score += 10.0
    elif fcode.startswith("PPL"):
        score += 4.0

    # Exact / normalized name match.
    city_norm = normalize_text(str(spec.get("city", "")))
    query_norm = normalize_text(str(spec.get("query", "")))
    res_name_norm = normalize_text(str(result.get("name", "")))
    if res_name_norm == city_norm or res_name_norm == query_norm:
        score += 18.0
    elif city_norm in res_name_norm or res_name_norm in city_norm:
        score += 8.0

    # Admin1 match if specified.
    expected_admin1 = (override or {}).get("admin1") or spec.get("admin1")
    if expected_admin1:
        exp_a1 = normalize_text(str(expected_admin1))
        res_a1 = normalize_text(str(result.get("admin1") or ""))
        if exp_a1 and res_a1 and (exp_a1 in res_a1 or res_a1 in exp_a1):
            score += 15.0

    # Distance from reference coordinates (when provided).
    ref_lat = (override or {}).get("latitude", spec.get("expected_lat"))
    ref_lon = (override or {}).get("longitude", spec.get("expected_lon"))
    res_lat = result.get("latitude")
    res_lon = result.get("longitude")
    if (
        ref_lat is not None
        and ref_lon is not None
        and res_lat is not None
        and res_lon is not None
    ):
        dist = haversine_km(
            float(ref_lat), float(ref_lon), float(res_lat), float(res_lon)
        )
        if dist < 25:
            score += 35.0
        elif dist < 100:
            score += 20.0
        elif dist < 300:
            score += 5.0
        else:
            score -= 60.0

    # Minimum population guard.
    pop = result.get("population") or 0
    if override and override.get("min_population"):
        if pop < int(override["min_population"]):
            score -= 40.0
    if pop > 0:
        score += min(10.0, math.log10(max(pop, 1)))

    # Prefer valid IANA timezone.
    if is_valid_timezone(result.get("timezone")):
        score += 5.0

    return score


def select_best_geocoding_result(
    spec: dict[str, Any],
    results: list[dict[str, Any]],
    override: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    """Select the highest-scoring geocoding match above minimum confidence threshold."""
    if not results:
        return None
    scored = [
        (score_geocoding_candidate(spec, item, override), item) for item in results
    ]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    best_score, best_item = scored[0]
    if best_score < 20.0:
        logger.warning(
            "Low geocoding confidence (%.1f) for %s (%s); rejecting ambiguous match.",
            best_score,
            spec.get("city"),
            spec.get("country_code"),
        )
        return None
    return best_item


def _load_cache(cache_path: Path, seed_cities_path: Path | None) -> dict[str, Any]:
    cache: dict[str, Any] = {}
    if seed_cities_path and seed_cities_path.exists():
        try:
            seed_data = read_json(seed_cities_path)
            records = (
                seed_data.get("cities", seed_data)
                if isinstance(seed_data, dict)
                else seed_data
            )
            for rec in records:
                if isinstance(rec, dict) and rec.get("city_id"):
                    cache[rec["city_id"]] = rec
        except Exception as exc:
            logger.warning(
                "Could not seed geocoding cache from %s: %s", seed_cities_path, exc
            )
    if cache_path.exists():
        try:
            raw_cache = read_json(cache_path)
            entries = (
                raw_cache.get("entries", raw_cache)
                if isinstance(raw_cache, dict)
                else {}
            )
            cache.update(entries)
        except Exception as exc:
            logger.warning("Could not read geocoding cache %s: %s", cache_path, exc)
    return cache


def geocode(
    cities: Path,
    *,
    output_path: Path | None = None,
    cache_path: Path | None = None,
    seed_cities_path: Path | None = None,
    http_client: HttpClient | None = None,
    refresh: bool = False,
) -> Path:
    """Resolve candidate cities using Open-Meteo Geocoding API with caching."""
    payload = read_json(cities)
    candidates = (
        payload.get("candidates", payload) if isinstance(payload, dict) else payload
    )

    resolved_cache_path = cache_path or (PROCESSED / "geocoding_cache.json")
    resolved_output_path = output_path or (RAW / "geocoding" / "resolved_cities.json")
    default_seed = (
        seed_cities_path if seed_cities_path is not None else (PUBLIC / "cities.json")
    )

    cache = {} if refresh else _load_cache(resolved_cache_path, default_seed)

    own_client = http_client is None
    client = http_client or HttpClient(min_interval=0.2)
    resolved_at = format_utc_iso(utc_now())

    resolved_records: list[dict[str, Any]] = []
    failed_cities: list[dict[str, Any]] = []
    cache_hits = 0
    api_lookups = 0

    try:
        for spec in candidates:
            city_id = spec["city_id"]
            override = GEOCODING_OVERRIDES.get(city_id)

            if not refresh and city_id in cache:
                cached = dict(cache[city_id])
                if is_valid_timezone(cached.get("timezone")) and (
                    cached.get("latitude") is not None
                    and cached.get("longitude") is not None
                ):
                    cached["geocoding_status"] = cached.get(
                        "geocoding_status", "cached"
                    )
                    # Preserve current source metadata from candidate catalog.
                    cached["source"] = spec.get("source", cached.get("source"))
                    cached["source_url"] = spec.get(
                        "source_url", cached.get("source_url")
                    )
                    cached["continent"] = spec.get("continent", cached.get("continent"))
                    resolved_records.append(cached)
                    cache_hits += 1
                    continue

            api_lookups += 1
            query_name = spec.get("query") or spec["city"]
            if query_name.startswith("South ") and spec.get("country") == "Kiribati":
                query_name = query_name.replace("South ", "", 1)
            params = {
                "name": query_name,
                "count": 10,
                "language": "en",
                "format": "json",
            }
            if spec.get("country_code"):
                params["countryCode"] = spec["country_code"]

            best: dict[str, Any] | None = None
            raw_candidates: list[dict[str, Any]] = []
            try:
                data = client.get_json(OPEN_METEO_GEOCODING_URL, params=params)
                raw_candidates = data.get("results") or []
                best = select_best_geocoding_result(spec, raw_candidates, override)
                # Retry without countryCode filter if empty (handles some edge cases).
                if best is None and "countryCode" in params:
                    params_fallback = {
                        k: v for k, v in params.items() if k != "countryCode"
                    }
                    data2 = client.get_json(
                        OPEN_METEO_GEOCODING_URL, params=params_fallback
                    )
                    raw_candidates = data2.get("results") or []
                    best = select_best_geocoding_result(spec, raw_candidates, override)
            except Exception as exc:
                logger.warning("Geocoding API failed for %s: %s", city_id, exc)

            if best is not None:
                resolved_cc = (
                    str(spec.get("country_code") or best.get("country_code") or "")
                    .upper()
                    .strip()
                )
                if not resolved_cc or len(resolved_cc) != 2:
                    failed_cities.append(
                        {"city_id": city_id, "reason": "missing_country_code"}
                    )
                    continue
                final_city_id = (
                    city_id
                    if spec.get("country_code")
                    else make_city_id(resolved_cc, spec["city"])
                )
                tz = (
                    spec.get("preferred_timezone")
                    or (override or {}).get("timezone")
                    or best.get("timezone")
                )
                status = "override_verified" if override else "verified"
                record = {
                    "city_id": final_city_id,
                    "city": spec["city"],
                    "country": spec["country"],
                    "country_code": resolved_cc,
                    "continent": spec.get("continent"),
                    "category": spec.get("category", "global_capital"),
                    "latitude": round(float(best["latitude"]), 5),
                    "longitude": round(float(best["longitude"]), 5),
                    "elevation": best.get("elevation"),
                    "timezone": str(tz),
                    "population": (
                        int(best["population"])
                        if best.get("population") is not None
                        else None
                    ),
                    "geonames_id": best.get("id"),
                    "feature_code": best.get("feature_code"),
                    "admin1": best.get("admin1"),
                    "source": spec.get("source", "curated"),
                    "source_url": spec.get("source_url", "curated://merrymetrics"),
                    "geocoding_status": status,
                    "geocoding_override_reason": (
                        str(override["reason"]) if override else None
                    ),
                    "candidate_count_evaluated": len(raw_candidates),
                    "resolved_at": resolved_at,
                }
                if not is_valid_timezone(record["timezone"]):
                    failed_cities.append(
                        {"city_id": city_id, "reason": "invalid_timezone"}
                    )
                    continue
                resolved_records.append(record)
                cache[city_id] = record
                cache[final_city_id] = record
            elif (
                override
                and override.get("latitude") is not None
                and override.get("longitude") is not None
                and override.get("timezone")
                and is_valid_timezone(str(override["timezone"]))
            ):
                record = {
                    "city_id": city_id,
                    "city": spec["city"],
                    "country": spec["country"],
                    "country_code": str(spec["country_code"]).upper(),
                    "continent": spec.get("continent"),
                    "category": spec.get("category", "global_capital"),
                    "latitude": round(float(override["latitude"]), 5),
                    "longitude": round(float(override["longitude"]), 5),
                    "elevation": None,
                    "timezone": str(override["timezone"]),
                    "population": None,
                    "geonames_id": None,
                    "feature_code": None,
                    "admin1": override.get("admin1"),
                    "source": spec.get("source", "curated"),
                    "source_url": spec.get("source_url", "curated://merrymetrics"),
                    "geocoding_status": "override_fallback",
                    "geocoding_override_reason": str(override["reason"]),
                    "candidate_count_evaluated": len(raw_candidates),
                    "resolved_at": resolved_at,
                }
                resolved_records.append(record)
                cache[city_id] = record
            else:
                failed_cities.append(
                    {"city_id": city_id, "reason": "no_confident_match"}
                )
    finally:
        if own_client:
            client.close()

    # Deduplicate by final resolved city_id (in case two Wikipedia aliases map identically).
    deduped_by_id: dict[str, dict[str, Any]] = {}
    for rec in resolved_records:
        deduped_by_id.setdefault(rec["city_id"], rec)
    resolved_records = [deduped_by_id[k] for k in sorted(deduped_by_id)]
    write_json_atomic(
        resolved_cache_path,
        {"updated_at": resolved_at, "entries": cache},
    )
    write_json_atomic(
        resolved_output_path,
        {
            "resolved_at": resolved_at,
            "requested_count": len(candidates),
            "verified_count": len(resolved_records),
            "failed_count": len(failed_cities),
            "cache_hits": cache_hits,
            "api_lookups": api_lookups,
            "failed_cities": failed_cities,
            "cities": resolved_records,
        },
    )
    logger.info(
        "Geocoding complete: %d/%d verified (cache hits=%d, API calls=%d, failed=%d)",
        len(resolved_records),
        len(candidates),
        cache_hits,
        api_lookups,
        len(failed_cities),
    )
    return resolved_output_path
