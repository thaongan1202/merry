"""MerryMetrics ETL pipeline CLI orchestrator."""

from __future__ import annotations

import argparse
import logging
import sys

from pipeline.bootstrap import bootstrap_from_public
from pipeline.config import log_level
from pipeline.extract.fetch_current import fetch_current
from pipeline.extract.fetch_forecast import fetch_forecast
from pipeline.extract.fetch_historical import fetch_historical_range
from pipeline.extract.geocode import geocode
from pipeline.extract.scrape_cities import scrape_cities
from pipeline.load.export_json import export_json, run_analytics
from pipeline.load.load_duckdb import DEFAULT_DB_PATH, load_duckdb
from pipeline.quality.validate import validate
from pipeline.transform.clean_cities import clean_cities
from pipeline.transform.clean_weather import clean_weather
from pipeline.transform.feature_engineering import feature_engineering
from pipeline.utils.constants import HISTORICAL_YEARS, WIKIPEDIA_CAPITALS_URL
from pipeline.utils.logger import configure
from pipeline.utils.paths import PROCESSED, PUBLIC, RAW

logger = logging.getLogger(__name__)


def run_full_pipeline(*, refresh_history: bool = False) -> None:
    """Execute the complete end-to-end MerryMetrics ETL pipeline."""
    logger.info("Starting FULL MerryMetrics pipeline")
    candidates_path = scrape_cities(WIKIPEDIA_CAPITALS_URL)
    resolved_cities_path = geocode(candidates_path)
    current_raw_path = fetch_current(resolved_cities_path)
    forecast_raw_path = fetch_forecast(resolved_cities_path)
    fetch_historical_range(
        resolved_cities_path, HISTORICAL_YEARS, force=refresh_history
    )

    clean_cities(resolved_cities_path)
    clean_weather(
        current_raw_path,
        historical_dir=RAW / "historical",
        forecast_file=forecast_raw_path,
    )
    feature_engineering(PROCESSED)
    report_path = validate(PROCESSED)
    db_path = load_duckdb(PROCESSED / "validated", db_path=DEFAULT_DB_PATH, mode="full")
    export_json(
        db_path,
        output_dir=PUBLIC,
        quality_report_path=report_path,
        forecast_meta_path=PROCESSED / "validated" / "christmas_forecast.json",
        features_path=PROCESSED / "city_features.json",
    )
    logger.info("FULL MerryMetrics pipeline complete.")


def run_incremental_update() -> None:
    """Refresh current weather and Dec 25 forecast without re-scraping history.

    Automatically bootstraps from committed public JSON on fresh runners.
    """
    logger.info("Starting INCREMENTAL MerryMetrics update")
    resolved_cities_path = RAW / "geocoding" / "resolved_cities.json"
    hist_dir = RAW / "historical"

    if not resolved_cities_path.exists() or not any(hist_dir.glob("christmas_*.json")):
        logger.info("Local caches missing; bootstrapping from %s", PUBLIC)
        bootstrap_from_public(public_dir=PUBLIC, raw_dir=RAW, processed_dir=PROCESSED)

    if not resolved_cities_path.exists():
        logger.warning("No seeded cities found; running full pipeline instead.")
        run_full_pipeline()
        return

    current_raw_path = fetch_current(resolved_cities_path)
    forecast_raw_path = fetch_forecast(resolved_cities_path)
    clean_cities(resolved_cities_path)
    clean_weather(
        current_raw_path,
        historical_dir=RAW / "historical",
        forecast_file=forecast_raw_path,
    )
    feature_engineering(PROCESSED)
    report_path = validate(PROCESSED)
    db_path = load_duckdb(
        PROCESSED / "validated", db_path=DEFAULT_DB_PATH, mode="incremental"
    )
    export_json(
        db_path,
        output_dir=PUBLIC,
        quality_report_path=report_path,
        forecast_meta_path=PROCESSED / "validated" / "christmas_forecast.json",
        features_path=PROCESSED / "city_features.json",
    )
    logger.info("INCREMENTAL MerryMetrics update complete.")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m pipeline.main",
        description="MerryMetrics ETL pipeline CLI",
    )
    parser.add_argument(
        "stage",
        nargs="?",
        default="pipeline",
        choices=[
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
        ],
        help="Pipeline stage or workflow to execute (default: pipeline).",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Force re-fetching cached geocoding or historical data.",
    )
    return parser


def main(argv: list[str] | None = None) -> None:
    level = log_level()
    configure(level)
    args = build_parser().parse_args(argv)
    stage = args.stage

    if stage == "pipeline":
        run_full_pipeline(refresh_history=args.refresh)
    elif stage == "update":
        run_incremental_update()
    elif stage == "bootstrap":
        bootstrap_from_public()
    elif stage == "scrape":
        scrape_cities(WIKIPEDIA_CAPITALS_URL)
    elif stage == "geocode":
        geocode(RAW / "candidates" / "city_candidates.json", refresh=args.refresh)
    elif stage == "fetch-current":
        fetch_current(RAW / "geocoding" / "resolved_cities.json")
    elif stage == "fetch-forecast":
        fetch_forecast(RAW / "geocoding" / "resolved_cities.json")
    elif stage == "fetch-history":
        fetch_historical_range(
            RAW / "geocoding" / "resolved_cities.json",
            HISTORICAL_YEARS,
            force=args.refresh,
        )
    elif stage == "transform":
        clean_cities(RAW / "geocoding" / "resolved_cities.json")
        clean_weather(RAW / "current" / "current_weather_raw.json")
        feature_engineering(PROCESSED)
    elif stage == "validate":
        validate(PROCESSED)
    elif stage == "load":
        load_duckdb(PROCESSED / "validated", db_path=DEFAULT_DB_PATH)
    elif stage == "analytics":
        results = run_analytics(DEFAULT_DB_PATH)
        for name, rows in results.items():
            print(f"{name}: {len(rows)} rows")
    elif stage == "export":
        export_json(DEFAULT_DB_PATH, output_dir=PUBLIC)
    else:
        print(f"Unknown stage: {stage}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
