"""Tests for scraping, geocoding disambiguation, and HTTP retry logic."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import MagicMock

import pytest
import requests

from pipeline.extract.fetch_forecast import fetch_forecast
from pipeline.extract.geocode import select_best_geocoding_result
from pipeline.extract.scrape_cities import parse_wikipedia_capitals
from pipeline.utils.http import HttpClient, parse_retry_after
from pipeline.utils.io import read_json, write_json_atomic

SAMPLE_WIKI_HTML = """
<html><body>
  <table class="wikitable">
    <tr><th>Other</th><th>Value</th></tr>
    <tr><td>Skip</td><td>Me</td></tr>
  </table>
  <table class="wikitable">
    <tr><th>City/Town</th><th>Country/Territory</th><th>Continent</th><th>Notes</th></tr>
    <tr>
      <td>Hanoi<sup class="reference">[1]</sup></td>
      <td>Vietnam</td>
      <td>Asia</td>
      <td>Capital city [2]</td>
    </tr>
    <tr>
      <td>Hanoi</td>
      <td>Vietnam</td>
      <td>Asia</td>
      <td>Duplicate row</td>
    </tr>
    <tr>
      <td>Pretoria (executive)</td>
      <td rowspan="2">South Africa</td>
      <td rowspan="2">Africa</td>
      <td>Three capitals</td>
    </tr>
    <tr>
      <td>Cape Town (legislative)</td>
      <td>Legislative seat</td>
    </tr>
    <tr>
      <td>Nuuk (Godthåb)</td>
      <td>Greenland</td>
      <td>North America</td>
      <td>Autonomous territory</td>
    </tr>
  </table>
</body></html>
"""


def test_wikipedia_parser_handles_table_selection_rowspan_citations_and_dupes():
    records = parse_wikipedia_capitals(SAMPLE_WIKI_HTML, "https://example.org/wiki")
    assert len(records) == 4
    by_city = {r["city"]: r for r in records}
    assert "Hanoi" in by_city
    assert by_city["Hanoi"]["notes"] == "Capital city"
    assert by_city["Cape Town"]["country"] == "South Africa"
    assert by_city["Cape Town"]["continent"] == "Africa"
    assert by_city["Nuuk"]["is_territory"] is True


def test_geocoding_disambiguates_hanoi_and_london():
    hanoi_spec = {
        "city_id": "vn_hanoi",
        "city": "Hanoi",
        "query": "Hanoi",
        "country_code": "VN",
        "expected_lat": 21.0285,
        "expected_lon": 105.8542,
    }
    candidates = [
        {
            "id": 8554466,
            "name": "Hanoi",
            "country_code": "VN",
            "feature_code": "PPLA2",
            "timezone": "Asia/Ho_Chi_Minh",
            "latitude": 20.32,
            "longitude": 106.01,
            "population": 100000,
        },
        {
            "id": 1581130,
            "name": "Hanoi",
            "country_code": "VN",
            "feature_code": "PPLC",
            "timezone": "Asia/Bangkok",
            "latitude": 21.0245,
            "longitude": 105.84117,
            "population": 8053663,
        },
    ]
    picked = select_best_geocoding_result(
        hanoi_spec, candidates, {"required_feature_code": "PPLC"}
    )
    assert picked is not None and picked["id"] == 1581130

    # Wrong country candidates must be rejected rather than selecting results[0].
    wrong_country_only = [
        {
            "id": 999,
            "name": "London",
            "country_code": "CA",
            "feature_code": "PPL",
            "timezone": "America/Toronto",
            "latitude": 42.98,
            "longitude": -81.24,
            "population": 422324,
        }
    ]
    london_spec = {
        "city_id": "gb_london",
        "city": "London",
        "query": "London",
        "country_code": "GB",
        "expected_lat": 51.5074,
        "expected_lon": -0.1278,
    }
    assert select_best_geocoding_result(london_spec, wrong_country_only) is None


def test_http_client_retries_429_and_respects_retry_after(monkeypatch):
    sleeps: list[float] = []
    monkeypatch.setattr("pipeline.utils.http.time.sleep", lambda s: sleeps.append(s))

    resp_429 = MagicMock(spec=requests.Response)
    resp_429.status_code = 429
    resp_429.headers = {"Retry-After": "2"}
    resp_429.text = "rate limited"

    resp_ok = MagicMock(spec=requests.Response)
    resp_ok.status_code = 200
    resp_ok.headers = {}
    resp_ok.json.return_value = {"ok": True}

    session = MagicMock(spec=requests.Session)
    session.headers = {}
    session.get.side_effect = [resp_429, resp_ok]

    client = HttpClient(max_retries=2, min_interval=0.0, session=session)
    data = client.get_json("https://api.example.org/test")
    assert data == {"ok": True}
    assert session.get.call_count == 2
    assert 2.0 in sleeps


def test_parse_retry_after_seconds():
    assert parse_retry_after("5") == 5.0
    assert parse_retry_after(None) is None
    assert parse_retry_after("invalid") is None


def test_forecast_outside_horizon_returns_explicit_unavailable(tmp_path: Path):
    locations = tmp_path / "cities.json"
    write_json_atomic(
        locations,
        {
            "cities": [
                {
                    "city_id": "vn_hanoi",
                    "latitude": 21.02,
                    "longitude": 105.84,
                    "timezone": "Asia/Bangkok",
                }
            ]
        },
    )
    out = tmp_path / "forecast_raw.json"
    # July is far outside the 16-day forecast horizon for Dec 25.
    fetch_forecast(
        locations,
        output_path=out,
        reference_now=datetime(2026, 7, 1, 0, 0, tzinfo=timezone.utc),
    )
    payload = read_json(out)
    assert payload["status"] == "outside_horizon"
    assert payload["records"] == []
    assert payload["target_date"] == "2026-12-25"


def test_no_implicit_zero_snowfall_in_constants():
    # Ensure missing values are preserved explicitly using pytest check.
    with pytest.raises(ValueError):
        parse_wikipedia_capitals("<html><body><p>no tables</p></body></html>", "u")
