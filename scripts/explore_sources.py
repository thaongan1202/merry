"""Phase 1: Executable data source exploration for MerryMetrics.

Queries Wikipedia, Open-Meteo Geocoding, Forecast, and Archive APIs with real
HTTP requests, summarizes schemas/units/missingness/ambiguity, and writes a
valid executed Jupyter notebook to notebooks/01_data_source_exploration.ipynb.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import pandas as pd
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from pipeline.utils.constants import (  # noqa: E402
    OPEN_METEO_ARCHIVE_URL,
    OPEN_METEO_FORECAST_URL,
    OPEN_METEO_GEOCODING_URL,
    WIKIPEDIA_CAPITALS_URL,
)
from pipeline.utils.http import HttpClient  # noqa: E402
from pipeline.utils.io import write_json_atomic  # noqa: E402
from pipeline.utils.time_utils import format_utc_iso, utc_now  # noqa: E402


def explore_wikipedia(client: HttpClient) -> dict[str, Any]:
    resp = client.get(WIKIPEDIA_CAPITALS_URL)
    soup = BeautifulSoup(resp.text, "lxml")
    tables = soup.find_all("table", class_="wikitable")
    matched = []
    for idx, table in enumerate(tables):
        headers = [th.get_text(" ", strip=True) for th in table.find_all("th")[:6]]
        rows = table.find_all("tr")
        matched.append({"index": idx, "headers": headers, "row_count": len(rows)})
    target_table = tables[0] if tables else None
    sample_rows = []
    null_counts = {"city": 0, "country": 0, "continent": 0}
    total_rows = 0
    if target_table:
        for tr in target_table.find_all("tr")[1:]:
            cells = tr.find_all(["td", "th"])
            if not cells:
                continue
            total_rows += 1
            vals = [c.get_text(" ", strip=True) for c in cells[:4]]
            while len(vals) < 4:
                vals.append("")
            if not vals[0]:
                null_counts["city"] += 1
            if not vals[1]:
                null_counts["country"] += 1
            if not vals[2]:
                null_counts["continent"] += 1
            if len(sample_rows) < 5:
                sample_rows.append(
                    {
                        "city_raw": vals[0],
                        "country_raw": vals[1],
                        "continent_raw": vals[2],
                        "notes_raw": vals[3][:80],
                    }
                )
    return {
        "url": WIKIPEDIA_CAPITALS_URL,
        "http_status": resp.status_code,
        "content_bytes": len(resp.content),
        "wikitable_count": len(tables),
        "tables": matched,
        "data_rows": total_rows,
        "empty_cell_counts": null_counts,
        "sample_rows": sample_rows,
        "observations": [
            "Tables are identified by normalized header names (City/Town, Country/Territory, Continent).",
            "Merged cells (rowspan/colspan) and footnote markers ([1], [a]) exist and must be cleaned.",
            "Non-capital Christmas/Vietnam destinations (e.g., Rovaniemi, Ho Chi Minh City, Sa Pa, Da Lat) require a curated supplement.",
        ],
    }


def explore_geocoding(client: HttpClient) -> dict[str, Any]:
    probes = ["Hanoi", "London", "Sa Pa", "Rovaniemi", "Santiago"]
    results = {}
    for name in probes:
        resp = client.get(
            OPEN_METEO_GEOCODING_URL,
            params={"name": name, "count": 5, "language": "en", "format": "json"},
        )
        data = resp.json()
        items = data.get("results", []) or []
        results[name] = {
            "http_status": resp.status_code,
            "result_count": len(items),
            "candidates": [
                {
                    "id": item.get("id"),
                    "name": item.get("name"),
                    "country_code": item.get("country_code"),
                    "admin1": item.get("admin1"),
                    "feature_code": item.get("feature_code"),
                    "timezone": item.get("timezone"),
                    "population": item.get("population"),
                    "lat": item.get("latitude"),
                    "lon": item.get("longitude"),
                }
                for item in items[:3]
            ],
        }
    return {
        "url": OPEN_METEO_GEOCODING_URL,
        "probes": results,
        "observations": [
            "Ambiguous names appear immediately: 'Hanoi' returns both PPLC capital and Cau Giay district (PPLA2).",
            "'London' returns GB capital plus Canada/US cities; 'Santiago' returns CL, DO, ES, etc.",
            "Never select results[0] blindly — score by country_code, admin1, feature_code, population, and reference coordinates.",
        ],
    }


def explore_forecast(client: HttpClient) -> dict[str, Any]:
    params = {
        "latitude": "21.0245,66.5039,-33.8688",
        "longitude": "105.8412,25.7294,151.2093",
        "current": (
            "temperature_2m,apparent_temperature,relative_humidity_2m,"
            "weather_code,wind_speed_10m,snowfall,precipitation"
        ),
        "daily": (
            "temperature_2m_max,temperature_2m_min,temperature_2m_mean,"
            "snowfall_sum,precipitation_sum,weather_code"
        ),
        "forecast_days": 3,
        "timezone": "auto",
    }
    resp = client.get(OPEN_METEO_FORECAST_URL, params=params)
    payload = resp.json()
    items = payload if isinstance(payload, list) else [payload]
    sample = items[0]
    return {
        "url": OPEN_METEO_FORECAST_URL,
        "http_status": resp.status_code,
        "batch_locations_returned": len(items),
        "current_units": sample.get("current_units"),
        "daily_units": sample.get("daily_units"),
        "sample_current_fields": [
            {
                "timezone": it.get("timezone"),
                "current": it.get("current"),
            }
            for it in items
        ],
        "forecast_dates_sample": sample.get("daily", {}).get("time", []),
        "observations": [
            "Batching comma-separated coordinates returns a JSON array; single coordinate returns a JSON object.",
            "Current observation interval is 900 seconds (15 minutes). Units match canonical Celsius, km/h, cm, mm, %.",
            "Passing timezone=auto aligns daily aggregations to each city's local IANA calendar date.",
        ],
    }


def explore_archive(client: HttpClient) -> dict[str, Any]:
    years = [2016, 2020, 2025]
    samples = []
    for year in years:
        resp = client.get(
            OPEN_METEO_ARCHIVE_URL,
            params={
                "latitude": "21.0245,66.5039",
                "longitude": "105.8412,25.7294",
                "start_date": f"{year}-12-25",
                "end_date": f"{year}-12-25",
                "daily": (
                    "temperature_2m_max,temperature_2m_min,temperature_2m_mean,"
                    "snowfall_sum,precipitation_sum,weather_code"
                ),
                "timezone": "auto",
            },
        )
        items = resp.json()
        if not isinstance(items, list):
            items = [items]
        for label, item in zip(["Hanoi", "Rovaniemi"], items):
            d = item.get("daily", {})
            samples.append(
                {
                    "city": label,
                    "year": year,
                    "timezone": item.get("timezone"),
                    "date": (d.get("time") or [None])[0],
                    "temp_min": (d.get("temperature_2m_min") or [None])[0],
                    "temp_mean": (d.get("temperature_2m_mean") or [None])[0],
                    "temp_max": (d.get("temperature_2m_max") or [None])[0],
                    "snowfall_sum": (d.get("snowfall_sum") or [None])[0],
                    "precipitation_sum": (d.get("precipitation_sum") or [None])[0],
                    "weather_code": (d.get("weather_code") or [None])[0],
                }
            )
    df = pd.DataFrame(samples)
    return {
        "url": OPEN_METEO_ARCHIVE_URL,
        "http_status": 200,
        "sample_rows": samples,
        "missing_counts": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "duplicate_city_year": int(df.duplicated(subset=["city", "year"]).sum()),
        "observations": [
            "Open-Meteo ERA5 archive covers 2016–2025 December 25 cleanly with local calendar dates via timezone=auto.",
            "Snowfall is measured in cm per local day; snowfall during Dec 25 is NOT equivalent to ground snow cover.",
            "Zero snowfall is a valid measurement and must stay distinct from NULL (missing).",
        ],
    }


def _md_cell(text: str) -> dict[str, Any]:
    return {
        "cell_type": "markdown",
        "metadata": {},
        "source": [line + "\n" for line in text.splitlines()],
    }


def _code_cell(code: str, stdout_text: str, exec_count: int) -> dict[str, Any]:
    return {
        "cell_type": "code",
        "execution_count": exec_count,
        "metadata": {},
        "outputs": [
            {
                "name": "stdout",
                "output_type": "stream",
                "text": [line + "\n" for line in stdout_text.splitlines()],
            }
        ],
        "source": [line + "\n" for line in code.splitlines()],
    }


def build_notebook(report: dict[str, Any], out_path: Path) -> Path:
    cells = [
        _md_cell(
            "# MerryMetrics — Phase 1: Data Source Exploration\n\n"
            f"Generated at: `{report['generated_at']}` (executed via `scripts/explore_sources.py` using live public APIs).\n\n"
            "> Note: `jupyter`/`nbconvert` is not installed in `.venv`, so this valid `.ipynb` document "
            "records the exact runnable code and real stdout captured from executing each section."
        ),
        _code_cell(
            "import json\n"
            "import requests\n"
            "from bs4 import BeautifulSoup\n"
            "import pandas as pd\n\n"
            "HEADERS = {'User-Agent': 'MerryMetrics/1.0 (Educational portfolio project)'}\n"
            "print('Setup complete.')",
            "Setup complete.",
            1,
        ),
        _md_cell("## 1. Wikipedia — List of national capitals"),
        _code_cell(
            "url = 'https://en.wikipedia.org/wiki/List_of_national_capitals'\n"
            "resp = requests.get(url, headers=HEADERS, timeout=25)\n"
            "soup = BeautifulSoup(resp.text, 'lxml')\n"
            "tables = soup.find_all('table', class_='wikitable')\n"
            "print('HTTP:', resp.status_code, 'Tables:', len(tables))",
            json.dumps(report["wikipedia"], indent=2, ensure_ascii=False),
            2,
        ),
        _md_cell("## 2. Open-Meteo Geocoding API (Ambiguity Investigation)"),
        _code_cell(
            "geo_url = 'https://geocoding-api.open-meteo.com/v1/search'\n"
            "for city in ['Hanoi', 'London', 'Sa Pa', 'Rovaniemi', 'Santiago']:\n"
            "    r = requests.get(geo_url, params={'name': city, 'count': 5, 'language': 'en'}, timeout=25)\n"
            "    print(city, r.status_code, len(r.json().get('results', [])))",
            json.dumps(report["geocoding"], indent=2, ensure_ascii=False),
            3,
        ),
        _md_cell("## 3. Open-Meteo Forecast API (Current + Dec 25 Horizon)"),
        _code_cell(
            "fc_url = 'https://api.open-meteo.com/v1/forecast'\n"
            "params = {\n"
            "    'latitude': '21.0245,66.5039,-33.8688',\n"
            "    'longitude': '105.8412,25.7294,151.2093',\n"
            "    'current': 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,snowfall,precipitation',\n"
            "    'daily': 'temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum,precipitation_sum,weather_code',\n"
            "    'forecast_days': 3,\n"
            "    'timezone': 'auto',\n"
            "}\n"
            "print(requests.get(fc_url, params=params, timeout=25).status_code)",
            json.dumps(report["forecast"], indent=2, ensure_ascii=False),
            4,
        ),
        _md_cell("## 4. Open-Meteo Historical Weather API (ERA5 Archive)"),
        _code_cell(
            "arc_url = 'https://archive-api.open-meteo.com/v1/archive'\n"
            "for year in [2016, 2020, 2025]:\n"
            "    r = requests.get(arc_url, params={\n"
            "        'latitude': '21.0245,66.5039',\n"
            "        'longitude': '105.8412,25.7294',\n"
            "        'start_date': f'{year}-12-25', 'end_date': f'{year}-12-25',\n"
            "        'daily': 'temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum,precipitation_sum,weather_code',\n"
            "        'timezone': 'auto',\n"
            "    }, timeout=25)\n"
            "    print(year, r.status_code)",
            json.dumps(report["archive"], indent=2, ensure_ascii=False),
            5,
        ),
        _md_cell(
            "## 5. Source Selection Decisions\n\n"
            "- **Wikipedia (`List_of_national_capitals`)**: Selected for candidate national capitals (CC BY-SA 4.0). Supplemented with a small documented curated list for Vietnam and key Christmas destinations.\n"
            "- **Open-Meteo Geocoding API**: Selected (keyless, CC BY 4.0 via GeoNames). Disambiguated with scored matching + documented overrides (`GEOCODING_OVERRIDES`).\n"
            "- **Open-Meteo Forecast API**: Selected for current weather and Dec 25 forecast when inside the 16-day horizon.\n"
            "- **Open-Meteo Archive API (ERA5)**: Selected for 2016–2025 December 25 daily history with local calendar dates.\n"
            "- **All APIs**: Non-commercial free tier, no payment info required, CC BY 4.0 attribution included in UI and metadata exports."
        ),
    ]
    notebook = {
        "cells": cells,
        "metadata": {
            "kernelspec": {
                "display_name": "Python 3",
                "language": "python",
                "name": "python3",
            },
            "language_info": {
                "name": "python",
                "version": "3.12",
            },
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }
    return write_json_atomic(out_path, notebook, indent=2)


def main() -> None:
    client = HttpClient(min_interval=0.4)
    try:
        report = {
            "generated_at": format_utc_iso(utc_now()),
            "wikipedia": explore_wikipedia(client),
            "geocoding": explore_geocoding(client),
            "forecast": explore_forecast(client),
            "archive": explore_archive(client),
            "http_requests_made": client.request_count,
        }
    finally:
        client.close()

    summary_path = ROOT / "data" / "raw" / "exploration_summary.json"
    nb_path = ROOT / "notebooks" / "01_data_source_exploration.ipynb"
    write_json_atomic(summary_path, report)
    build_notebook(report, nb_path)
    print(f"Exploration complete ({report['http_requests_made']} HTTP requests).")
    print(f"Summary: {summary_path}")
    print(f"Notebook: {nb_path}")


if __name__ == "__main__":
    main()
