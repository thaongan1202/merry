"""Tests for DuckDB loading, idempotency, SQL analytics, JSON export, and bootstrap."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from pipeline.bootstrap import bootstrap_from_public
from pipeline.load.export_json import export_json
from pipeline.load.load_duckdb import get_table_counts, load_duckdb
from pipeline.utils.io import read_json, write_json_atomic


def _seed_validated_dir(validated_dir: Path) -> None:
    write_json_atomic(
        validated_dir / "cities.json",
        {
            "cities": [
                {
                    "city_id": "fi_rovaniemi",
                    "city": "Rovaniemi",
                    "country": "Finland",
                    "country_code": "FI",
                    "continent": "Europe",
                    "category": "christmas",
                    "latitude": 66.5039,
                    "longitude": 25.7294,
                    "elevation": 90.0,
                    "timezone": "Europe/Helsinki",
                    "population": 63000,
                    "source": "curated",
                    "source_url": "curated://merrymetrics",
                    "geocoding_status": "verified",
                    "geocoding_override_reason": None,
                },
                {
                    "city_id": "vn_hanoi",
                    "city": "Hanoi",
                    "country": "Vietnam",
                    "country_code": "VN",
                    "continent": "Asia",
                    "category": "vietnam",
                    "latitude": 21.0245,
                    "longitude": 105.8412,
                    "elevation": 10.0,
                    "timezone": "Asia/Bangkok",
                    "population": 8053663,
                    "source": "wikipedia",
                    "source_url": "https://example.org",
                    "geocoding_status": "override_verified",
                    "geocoding_override_reason": "test",
                },
            ]
        },
    )
    write_json_atomic(
        validated_dir / "current_weather.json",
        {
            "retrieved_at": "2026-12-24T00:00:00Z",
            "records": [
                {
                    "city_id": "fi_rovaniemi",
                    "observed_at": "2026-12-24T00:00:00Z",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                    "interval_seconds": 900,
                    "temperature": -5.0,
                    "apparent_temperature": -9.0,
                    "humidity": 82.0,
                    "wind_speed": 12.0,
                    "snowfall": 0.4,
                    "precipitation": 0.4,
                    "weather_code": 71,
                    "weather_description": "Slight snowfall",
                },
                {
                    "city_id": "vn_hanoi",
                    "observed_at": "2026-12-24T00:00:00Z",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                    "interval_seconds": 900,
                    "temperature": 17.0,
                    "apparent_temperature": 16.5,
                    "humidity": 78.0,
                    "wind_speed": 8.0,
                    "snowfall": 0.0,
                    "precipitation": 0.0,
                    "weather_code": 2,
                    "weather_description": "Partly cloudy",
                },
            ],
        },
    )
    write_json_atomic(
        validated_dir / "historical_weather.json",
        {
            "records": [
                {
                    "city_id": "fi_rovaniemi",
                    "christmas_date": "2024-12-25",
                    "year": 2024,
                    "temp_min": -8.0,
                    "temp_mean": -4.0,
                    "temp_max": -1.0,
                    "snowfall_sum": 1.5,
                    "precipitation_sum": 2.0,
                    "weather_code": 73,
                    "weather_description": "Moderate snowfall",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                },
                {
                    "city_id": "fi_rovaniemi",
                    "christmas_date": "2025-12-25",
                    "year": 2025,
                    "temp_min": -6.0,
                    "temp_mean": -2.0,
                    "temp_max": 1.0,
                    "snowfall_sum": None,  # missing must not count in denominator
                    "precipitation_sum": 0.0,
                    "weather_code": 3,
                    "weather_description": "Overcast",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                },
                {
                    "city_id": "vn_hanoi",
                    "christmas_date": "2024-12-25",
                    "year": 2024,
                    "temp_min": 14.0,
                    "temp_mean": 18.0,
                    "temp_max": 23.0,
                    "snowfall_sum": 0.0,
                    "precipitation_sum": 0.0,
                    "weather_code": 1,
                    "weather_description": "Mainly clear",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                },
            ]
        },
    )
    write_json_atomic(
        validated_dir / "christmas_forecast.json",
        {
            "status": "available",
            "target_date": "2026-12-25",
            "retrieved_at": "2026-12-24T00:00:00Z",
            "days_until_target": 1,
            "max_horizon_days": 15,
            "records": [
                {
                    "city_id": "fi_rovaniemi",
                    "forecast_date": "2026-12-25",
                    "year": 2026,
                    "temp_min": -3.0,
                    "temp_mean": -1.0,  # +2.0 vs historical mean (-3.0)
                    "temp_max": 1.0,
                    "snowfall_sum": 0.5,
                    "precipitation_sum": 1.0,
                    "weather_code": 71,
                    "weather_description": "Slight snowfall",
                    "retrieved_at": "2026-12-24T00:00:00Z",
                }
            ],
        },
    )
    write_json_atomic(
        validated_dir / "data_quality_report.json",
        {
            "executed_at": "2026-12-24T00:00:00Z",
            "status": "passed",
            "rows_received": 8,
            "rows_accepted": 8,
            "rows_rejected": 0,
            "failed_cities": [],
            "coverage": {"valid_city_count": 2},
        },
    )


def test_duckdb_idempotent_load_and_sql_analytics(tmp_path: Path):
    validated = tmp_path / "validated"
    _seed_validated_dir(validated)
    db_file = tmp_path / "test.duckdb"

    load_duckdb(validated, db_path=db_file, mode="full")
    counts_first = get_table_counts(db_file)
    # Re-run exact same load -> zero duplicates!
    load_duckdb(validated, db_path=db_file, mode="full")
    counts_second = get_table_counts(db_file)
    assert counts_first == counts_second
    assert counts_second == {
        "dim_city": 2,
        "fact_weather": 2,
        "fact_christmas": 3,
        "fact_forecast": 1,
    }

    out_dir = tmp_path / "public"
    export_json(
        db_file,
        output_dir=out_dir,
        quality_report_path=validated / "data_quality_report.json",
        forecast_meta_path=validated / "christmas_forecast.json",
        features_path=tmp_path / "nonexistent.json",
        allow_coverage_drop=True,
    )

    analytics = read_json(out_dir / "analytics.json")
    stats = {r["city_id"]: r for r in analytics["city_historical_stats"]}
    # Rovaniemi: 1 snow day out of 1 VALID snowfall year (2025 is NULL) -> 1.0
    assert stats["fi_rovaniemi"]["snow_days"] == 1
    assert stats["fi_rovaniemi"]["valid_snow_years"] == 1
    assert stats["fi_rovaniemi"]["snowfall_frequency"] == 1.0
    # Forecast anomaly: -1.0 (daily mean) - (-3.0 historical daily mean) = +2.0
    fc_row = analytics["forecast_vs_baseline"][0]
    assert fc_row["anomaly_celsius"] == 2.0
    assert fc_row["anomaly_label"] == "warmer"

    # Strict JSON check across all 7 exported files.
    for fname in [
        "cities.json",
        "current_weather.json",
        "historical_weather.json",
        "christmas_forecast.json",
        "analytics.json",
        "metadata.json",
        "data_quality.json",
    ]:
        text = (out_dir / fname).read_text(encoding="utf-8")
        assert "NaN" not in text and "Infinity" not in text
        json.loads(text)

    # Fresh-runner bootstrap check.
    seeded = bootstrap_from_public(
        public_dir=out_dir,
        raw_dir=tmp_path / "fresh_raw",
        processed_dir=tmp_path / "fresh_processed",
    )
    assert seeded["cities"] == 2
    assert seeded["historical_records"] == 3
    assert seeded["historical_years"] == 2


def test_export_protects_last_known_good_on_coverage_drop(tmp_path: Path):
    validated = tmp_path / "validated"
    _seed_validated_dir(validated)
    db_file = tmp_path / "test.duckdb"
    load_duckdb(validated, db_path=db_file, mode="full")

    out_dir = tmp_path / "public"
    out_dir.mkdir()
    write_json_atomic(
        out_dir / "metadata.json",
        {"valid_city_count": 53, "coverage": {"historical_actual_rows": 530}},
    )
    with pytest.raises(RuntimeError, match="city count dropped sharply"):
        export_json(
            db_file,
            output_dir=out_dir,
            quality_report_path=validated / "data_quality_report.json",
            forecast_meta_path=validated / "christmas_forecast.json",
            allow_coverage_drop=False,
        )
    # Previous metadata remains intact!
    assert read_json(out_dir / "metadata.json")["valid_city_count"] == 53
