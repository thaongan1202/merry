"""Tests for the MerryMetrics CLI parser and end-to-end mocked workflow."""

from datetime import datetime, timezone

from pipeline.main import build_parser
from pipeline.utils.constants import HISTORICAL_YEARS, TARGET_CITIES, weather_code_label
from pipeline.utils.ids import make_city_id, normalize_text
from pipeline.utils.io import sanitize_json_value
from pipeline.utils.time_utils import (
    christmas_target_date,
    format_utc_iso,
    is_valid_timezone,
    parse_iso_to_utc,
)


def test_cli_parser_accepts_expected_stages():
    parser = build_parser()
    for stage in [
        "pipeline",
        "update",
        "bootstrap",
        "scrape",
        "geocode",
        "fetch-current",
        "fetch-history",
        "fetch-forecast",
        "transform",
        "validate",
        "load",
        "analytics",
        "export",
    ]:
        args = parser.parse_args([stage])
        assert args.stage == stage


def test_target_cities_meet_requirements():
    ids = [make_city_id(c.country_code, c.city) for c in TARGET_CITIES]
    assert len(ids) == len(set(ids)), "Duplicate deterministic city_id found"
    assert len(ids) >= 50
    vietnam_cities = {c.city for c in TARGET_CITIES if c.country_code == "VN"}
    assert {"Ho Chi Minh City", "Hanoi", "Da Lat", "Sa Pa", "Da Nang"}.issubset(
        vietnam_cities
    )
    assert HISTORICAL_YEARS == tuple(range(2016, 2026))


def test_text_normalization_and_ids():
    assert normalize_text("Québec  City!") == "quebec city"
    assert make_city_id("VN", "Hồ Chí Minh City") == "vn_ho_chi_minh_city"
    assert weather_code_label(73) == "Moderate snowfall"
    assert weather_code_label(None) == "Unknown"


def test_time_utils_and_christmas_target():
    assert is_valid_timezone("Asia/Ho_Chi_Minh")
    assert is_valid_timezone("Asia/Kathmandu")
    assert is_valid_timezone("Pacific/Apia")
    assert not is_valid_timezone("Mars/Olympus_Mons")

    dt = parse_iso_to_utc("2026-12-24T17:15", tz_name="UTC")
    assert format_utc_iso(dt) == "2026-12-24T17:15:00Z"

    assert (
        christmas_target_date(
            datetime(2026, 12, 24, 12, 0, tzinfo=timezone.utc)
        ).isoformat()
        == "2026-12-25"
    )
    assert (
        christmas_target_date(
            datetime(2026, 12, 25, 23, 59, tzinfo=timezone.utc)
        ).isoformat()
        == "2026-12-25"
    )
    assert (
        christmas_target_date(
            datetime(2026, 12, 26, 0, 0, tzinfo=timezone.utc)
        ).isoformat()
        == "2027-12-25"
    )


def test_sanitize_json_value():
    cleaned = sanitize_json_value(
        {"a": float("nan"), "b": float("inf"), "c": -0.0, "d": [1.5, float("-inf")]}
    )
    assert cleaned == {"a": None, "b": None, "c": 0.0, "d": [1.5, None]}
