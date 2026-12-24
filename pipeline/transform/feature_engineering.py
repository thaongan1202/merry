"""Phase 4C: Feature engineering for per-city Christmas weather summaries."""

from __future__ import annotations

import logging
from collections import defaultdict
from pathlib import Path
from typing import Any

from pipeline.utils.io import read_json, write_json_atomic
from pipeline.utils.paths import PROCESSED

logger = logging.getLogger(__name__)


def compute_snowfall_stats(
    rows: list[dict[str, Any]],
) -> tuple[int, int, float | None]:
    """Compute (snow_days, valid_days, frequency) excluding missing snowfall values.

    NOTE: This is historical snowfall frequency (snowfall_sum > 0 cm on Dec 25),
    NOT a forecast probability and NOT ground snow cover (White Christmas).
    """
    valid = [r["snowfall_sum"] for r in rows if r.get("snowfall_sum") is not None]
    valid_count = len(valid)
    if valid_count == 0:
        return 0, 0, None
    snow_days = sum(1 for val in valid if val > 0)
    return snow_days, valid_count, round(snow_days / valid_count, 4)


def compute_linear_trend(points: list[tuple[int, float]]) -> float | None:
    """Compute simple OLS slope (°C per decade) when >= 3 valid years exist."""
    n = len(points)
    if n < 3:
        return None
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    denom = sum((x - mean_x) ** 2 for x in xs)
    if denom == 0:
        return None
    slope_per_year = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys)) / denom
    return round(slope_per_year * 10.0, 3)


def feature_engineering(
    clean_weather: Path,
    *,
    output_path: Path | None = None,
) -> Path:
    """Build derived city-level historical features and forecast anomalies."""
    base_dir = clean_weather if clean_weather.is_dir() else clean_weather.parent
    hist_path = base_dir / "historical_weather_clean.json"
    fc_path = base_dir / "christmas_forecast_clean.json"
    out_path = output_path or (PROCESSED / "city_features.json")

    hist_rows = read_json(hist_path).get("records", []) if hist_path.exists() else []
    fc_rows = read_json(fc_path).get("records", []) if fc_path.exists() else []

    by_city: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in hist_rows:
        by_city[row["city_id"]].append(row)

    fc_by_city = {r["city_id"]: r for r in fc_rows}

    features: list[dict[str, Any]] = []
    for city_id in sorted(by_city):
        rows = sorted(by_city[city_id], key=lambda r: r["christmas_date"])
        valid_means = [
            (int(r["year"]), float(r["temp_mean"]))
            for r in rows
            if r.get("temp_mean") is not None and r.get("year") is not None
        ]
        mean_vals = [v for _, v in valid_means]
        mean_temp = round(sum(mean_vals) / len(mean_vals), 2) if mean_vals else None
        snow_days, valid_snow_days, snow_freq = compute_snowfall_stats(rows)

        coldest_row = min(
            (r for r in rows if r.get("temp_mean") is not None),
            key=lambda r: r["temp_mean"],
            default=None,
        )
        warmest_row = max(
            (r for r in rows if r.get("temp_mean") is not None),
            key=lambda r: r["temp_mean"],
            default=None,
        )

        # Comparable anomaly: forecast daily mean minus historical Dec 25 daily mean average.
        fc = fc_by_city.get(city_id)
        forecast_anomaly = None
        if fc and fc.get("temp_mean") is not None and mean_temp is not None:
            forecast_anomaly = round(float(fc["temp_mean"]) - mean_temp, 2)

        features.append(
            {
                "city_id": city_id,
                "years_observed": len(rows),
                "temp_valid_years": len(mean_vals),
                "mean_christmas_temp": mean_temp,
                "temp_trend_per_decade": compute_linear_trend(valid_means),
                "snow_days": snow_days,
                "valid_snow_years": valid_snow_days,
                "snowfall_frequency": snow_freq,
                "coldest_christmas_year": coldest_row["year"] if coldest_row else None,
                "coldest_christmas_temp": (
                    coldest_row["temp_mean"] if coldest_row else None
                ),
                "warmest_christmas_year": warmest_row["year"] if warmest_row else None,
                "warmest_christmas_temp": (
                    warmest_row["temp_mean"] if warmest_row else None
                ),
                "forecast_mean_anomaly_vs_baseline": forecast_anomaly,
            }
        )

    write_json_atomic(
        out_path,
        {
            "city_count": len(features),
            "features": features,
        },
    )
    logger.info("Engineered features for %d cities -> %s", len(features), out_path)
    return out_path
