/**
 * Compatibility re-exports bridging existing imports & Node 22 unit tests
 * to the centralized visualConfig module.
 */
export {
  HISTORICAL_YEARS_FALLBACK,
  PLAYBACK_SPEEDS,
  SNOWFALL_COLORS,
  TEMPERATURE_SCALE,
} from "../config/visualConfig.ts";

export const MISSING_MARKER_COLOR = "#64748b";
export const SELECTED_MARKER_COLOR = "#f6cf83";
