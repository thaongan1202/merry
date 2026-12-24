import {
  MISSING_MARKER_COLOR,
  SNOWFALL_COLORS,
  TEMPERATURE_SCALE,
} from "../constants/config.ts";

export function formatTemp(
  value: number | null | undefined,
  digits = 1,
): string {
  if (value === null || value === undefined || Number.isNaN(value))
    return "N/A";
  const rounded = Object.is(Number(value.toFixed(digits)), -0)
    ? 0
    : Number(value.toFixed(digits));
  return `${rounded.toFixed(digits)}°C`;
}

export function formatSignedTemp(
  value: number | null | undefined,
  digits = 1,
): string {
  if (value === null || value === undefined || Number.isNaN(value))
    return "N/A";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(digits)}°C`;
}

export function formatSnowfall(
  value: number | null | undefined,
  digits = 2,
): string {
  if (value === null || value === undefined || Number.isNaN(value))
    return "N/A";
  return `${value.toFixed(digits)} cm`;
}

export function formatPrecipitation(
  value: number | null | undefined,
  digits = 1,
): string {
  if (value === null || value === undefined || Number.isNaN(value))
    return "N/A";
  return `${value.toFixed(digits)} mm`;
}

export function formatWind(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value))
    return "N/A";
  return `${value.toFixed(1)} km/h`;
}

export function formatHumidity(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value))
    return "N/A";
  return `${Math.round(value)}%`;
}

export function formatPercent(
  ratio: number | null | undefined,
  digits = 0,
): string {
  if (ratio === null || ratio === undefined || Number.isNaN(ratio))
    return "N/A";
  return `${(ratio * 100).toFixed(digits)}%`;
}

export function getTemperatureColor(temp: number | null | undefined): string {
  if (temp === null || temp === undefined || Number.isNaN(temp)) {
    return MISSING_MARKER_COLOR;
  }
  for (const bucket of TEMPERATURE_SCALE) {
    if (temp < bucket.max) {
      return bucket.color;
    }
  }
  return TEMPERATURE_SCALE[TEMPERATURE_SCALE.length - 1].color;
}

export function getSnowfallColor(snowfall: number | null | undefined): string {
  if (snowfall === null || snowfall === undefined || Number.isNaN(snowfall)) {
    return SNOWFALL_COLORS.missing;
  }
  if (snowfall <= 0) return SNOWFALL_COLORS.none;
  if (snowfall < 1) return SNOWFALL_COLORS.light;
  if (snowfall < 5) return SNOWFALL_COLORS.moderate;
  return SNOWFALL_COLORS.heavy;
}

export function formatUtcTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Unavailable";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export function isTimestampStale(
  iso: string | null | undefined,
  staleThresholdHours: number,
  nowMs: number = Date.now(),
): boolean {
  if (!iso) return true;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return true;
  const ageHours = (nowMs - date.getTime()) / 3_600_000;
  return ageHours > staleThresholdHours;
}

export function formatHourDiff(hours: number): string {
  if (hours === 0) return "Same local time";
  const sign = hours > 0 ? "+" : "−";
  const abs = Math.abs(hours);
  const whole = Math.floor(abs);
  const mins = Math.round((abs - whole) * 60);
  if (mins === 0) return `${sign}${whole}h`;
  return `${sign}${whole}h ${mins}m`;
}
