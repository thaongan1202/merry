"""Tests for transformation normalization, feature engineering, and quality checks."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from pipeline.quality.validate import validate
from pipeline.transform.clean_weather import (
    normalize_current_record,
    normalize_daily_record,
)
from pipeline.transform.feature_engineering import compute_snowfall_stats
from pipeline.utils.io import read_json, write_json_atomic


def test_unit_normalization_and_missing_snowfall_preserved():
    raw_cur = {
        "city_id": "fi_rovaniemi",
        "timezone": "Europe/Helsinki",
        "retrieved_at": "2026-12-24T00:00:00Z",
        "current_units": {
            "temperature_2m": "°F",
            "apparent_temperature": "°F",
            "wind_speed_10m": "mph",
            "snowfall": "inch",
            "precipitation": "inch",
        },
        "current": {
            "time": "2026-12-24T00:00",
            "interval": 900,
            "temperature_2m": 32.0,
            "apparent_temperature": 23.0,
            "relative_humidity_2m": 85,
            "wind_speed_10m": 10.0,
            "snowfall": None,  # Missing MUST stay None, never 0!
            "precipitation": 0.1,
            "weather_code": 71,
        },
    }
    norm = normalize_current_record(raw_cur)
    assert norm is not None
    assert norm["temperature"] == 0.0
    assert norm["apparent_temperature"] == -5.0
    assert norm["wind_speed"] == 16.09
    assert norm["snowfall"] is None
    assert norm["precipitation"] == 2.54
    assert norm["observed_at"] == "2026-12-24T00:00:00Z"


def test_daily_normalization_handles_nulls_and_zeros():
    raw_daily = {
        "city_id": "fi_rovaniemi",
        "timezone": "Europe/Helsinki",
        "daily_units": {"snowfall_sum": "cm", "precipitation_sum": "mm"},
        "daily": {
            "time": ["2024-12-25", "2025-12-25"],
            "temperature_2m_min": [-5.0, -8.0],
            "temperature_2m_max": [1.0, 2.0],
            "temperature_2m_mean": [-2.0, -3.0],
            "snowfall_sum": [0.0, None],
            "precipitation_sum": [0.0, 0.5],
            "weather_code": [3, 71],
        },
    }
    rows = normalize_daily_record(raw_daily, date_field="christmas_date")
    assert rows[0]["snowfall_sum"] == 0.0
    assert rows[1]["snowfall_sum"] is None


def test_snowfall_frequency_excludes_missing_from_denominator():
    rows = [
        {"snowfall_sum": 1.2},
        {"snowfall_sum": 0.0},
        {"snowfall_sum": None},
        {"snowfall_sum": 0.4},
    ]
    snow_days, valid_days, freq = compute_snowfall_stats(rows)
    assert snow_days == 2
    assert valid_days == 3  # Missing excluded!
    assert freq == round(2 / 3, 4)

    assert compute_snowfall_stats([{"snowfall_sum": None}]) == (0, 0, None)


def test_validate_catches_bad_rows_and_preserves_valid_rows(tmp_path: Path):
    write_json_atomic(
        tmp_path / "cities_clean.json",
        {
            "cities": [
                {
                    "city_id": "vn_hanoi",
                    "city": "Hanoi",
                    "country": "Vietnam",
                    "country_code": "VN",
                    "continent": "Asia",
                    "latitude": 21.02,
                    "longitude": 105.84,
                    "timezone": "Asia/Bangkok",
                    "source": "wikipedia",
                    "source_url": "https://example.org",
                    "geocoding_status": "verified",
                },
                {
                    "city_id": "bad_coords",
                    "city": "Nowhere",
                    "country": "X",
                    "country_code": "XX",
                    "latitude": 999.0,
                    "longitude": 0.0,
                    "timezone": "UTC",
                },
                {
                    "city_id": "bad_tz",
                    "city": "NoZone",
                    "country": "X",
                    "country_code": "XX",
                    "latitude": 10.0,
                    "longitude": 10.0,
                    "timezone": "Fake/Zone",
                },
            ]
        },
    )
    write_json_atomic(
        tmp_path / "current_weather_clean.json",
        {
            "retrieved_at": "2026-12-24T00:00:00Z",
            "records": [
                {
                    "city_id": "vn_hanoi",
                    "observed_at": "2026-12-23T18:00:00Z",  # 6h stale
                    "retrieved_at": "2026-12-24T00:00:00Z",
                    "temperature": 16.0,
                    "humidity": 80.0,
                    "snowfall": 0.0,
                    "precipitation": 0.0,
                },
                {
                    "city_id": "vn_hanoi",
                    "observed_at": "2026-12-24T00:00:00Z",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                    "temperature": 16.0,
                    "humidity": 120.0,  # invalid > 100
                    "snowfall": -1.0,  # invalid < 0
                    "precipitation": 0.0,
                },
                {
                    "city_id": "orphan_city",
                    "observed_at": "2026-12-24T00:00:00Z",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                    "temperature": 10.0,
                },
            ],
        },
    )
    write_json_atomic(
        tmp_path / "historical_weather_clean.json",
        {
            "records": [
                {
                    "city_id": "vn_hanoi",
                    "christmas_date": "2025-12-25",
                    "year": 2025,
                    "temp_min": 25.0,  # > temp_max
                    "temp_max": 18.0,
                    "temp_mean": 20.0,
                    "snowfall_sum": 0.0,
                    "precipitation_sum": 0.0,
                },
                {
                    "city_id": "vn_hanoi",
                    "christmas_date": "2025-12-24",  # not Dec 25
                    "year": 2025,
                    "temp_min": 15.0,
                    "temp_max": 22.0,
                    "temp_mean": 18.0,
                    "snowfall_sum": None,
                    "precipitation_sum": 0.0,
                },
                {
                    "city_id": "vn_hanoi",
                    "christmas_date": "2024-12-25",
                    "year": 2024,
                    "temp_min": 14.0,
                    "temp_max": 22.0,
                    "temp_mean": 18.0,
                    "snowfall_sum": None,
                    "precipitation_sum": 0.0,
                },
            ]
        },
    )
    write_json_atomic(
        tmp_path / "christmas_forecast_clean.json",
        {"status": "unavailable", "records": []},
    )

    report_path = validate(
        tmp_path, reference_now=datetime(2026, 12, 24, 0, 0, tzinfo=timezone.utc)
    )
    report = read_json(report_path)
    assert report["rows_rejected"] == 6
    assert report["dataset_breakdown"]["cities"]["accepted"] == 1
    assert report["dataset_breakdown"]["historical"]["accepted"] == 1
    assert report["stale_current_records"] == 1
    assert report["missing_values"]["historical.snowfall_sum"] == 2
