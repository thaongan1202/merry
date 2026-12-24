/**
 * Centralized visual and graphics configuration for MerryMetrics.
 * Theme: "Cozy Twilight Snow Globe" — twilight indigo-plum horizon, frosted pine Earth,
 * warm fairy-light illumination, delicate glass bubble sheen, and snow-pearl atmosphere.
 */

export type QualityPreset = "high" | "medium" | "low";
export type SnowIntensity = "off" | "low" | "normal";
export type RegionalMetric =
  | "none"
  | "current_temp"
  | "historical_mean"
  | "historical_snowfall"
  | "forecast_anomaly";

export const PALETTE = {
  // Twilight plum–indigo sky inspired by cozy winter evenings
  spaceBlack: "#151B38",
  cosmicNavy: "#242146",
  twilightHorizon: "#4C2A45",
  oceanDark: "#152344",
  deepBurgundy: "#3A223C",
  landDark: "#1E4D45", // Frosted velvet pine green
  rubyPrimary: "#E46D85", // Soft cranberry berry accent (replaces harsh crimson)
  rubyLight: "#F394A7", // Blush rose berry highlight
  atmosphereRed: "#E8ECFF", // Soft moonlight pearl rim
  champagne: "#F6D58E", // Warm fairy-light gold
  champagneLight: "#FFE8B8",
  warmIvory: "#FFF6E5",
  snowWhite: "#F4F8FF",
  pineSoft: "#4EA192",
  textPrimary: "#FFF8EE",
  textSecondary: "#CEC7DC",
  glassBackground: "#1C1A30",
  // Scientific quantitative accents (strictly preserved for data clarity)
  iceDeep: "#60A5FA",
  iceBright: "#93C5FD",
  mintCool: "#6EE7B7",
  amberWarm: "#FBBF24",
  emberHot: "#F87171",
} as const;

export const QUALITY_PRESETS: Record<
  QualityPreset,
  {
    landParticles: number;
    coastParticles: number;
    shellDots: number;
    stars: number;
    snowFlakes: number;
    maxDpr: number;
    orbitalNodes: number;
  }
> = {
  high: {
    landParticles: 85_000,
    coastParticles: 16_000,
    shellDots: 5_200,
    stars: 2_600,
    snowFlakes: 130,
    maxDpr: 2.0,
    orbitalNodes: 40,
  },
  medium: {
    landParticles: 45_000,
    coastParticles: 9_000,
    shellDots: 3_600,
    stars: 1_700,
    snowFlakes: 85,
    maxDpr: 1.5,
    orbitalNodes: 26,
  },
  low: {
    landParticles: 20_000,
    coastParticles: 4_500,
    shellDots: 2_000,
    stars: 950,
    snowFlakes: 48,
    maxDpr: 1.25,
    orbitalNodes: 16,
  },
};

export const GLOBE_VISUAL = {
  radius: 1.0,
  shellRadius: 1.032,
  glassRadius: 1.115, // Translucent snow-globe crystal dome
  haloRadius: 1.24,
  oceanColor: PALETTE.oceanDark,
  landTintColor: PALETTE.landDark,
  deepShadowColor: "#0D152E",
  rubyColor: PALETTE.rubyPrimary,
  rubyLightColor: PALETTE.rubyLight,
  atmosphereColor: PALETTE.atmosphereRed,
  atmosphereIntensity: 0.42,
  rimGoldColor: PALETTE.champagneLight,
  coastLineColor: "#F8DCA0", // Soft fairy-gold coastlines
  borderLineColor: "#A6CCC6", // Gentle frosty sage borders
  borderOpacityBase: 0.42,
  borderOpacityClose: 0.78,
  coastOpacityBase: 0.68,
  coastOpacityClose: 0.92,
  particleBaseSize: 0.0125,
  cameraDefaultDistance: 3.65,
  cameraMinDistance: 1.48,
  cameraMaxDistance: 5.4,
  cameraFocusDistance: 2.15,
  cameraRegionalDistance: 2.45,
  cameraFov: 40,
  cameraTransitionMs: 1150,
  autoRotateSpeed: 0.042,
  defaultLat: 24,
  defaultLng: 18,
  selectedOffsetLng: 10,
} as const;

export const MARKER_VISUAL = {
  defaultColor: PALETTE.champagne,
  celebratingColor: PALETTE.champagneLight,
  snowingColor: PALETTE.snowWhite,
  selectedColor: PALETTE.warmIvory,
  missingColor: "#7E7890",
  baseSize: 0.046,
  selectedSize: 0.115,
  surfaceOffset: 0.011,
} as const;

export const SNOW_VISUAL = {
  defaultIntensity: "normal" as SnowIntensity,
  driftSpeedMultiplier: 0.92,
  maxOpacity: 0.72,
} as const;

export interface AudioTrack {
  id: string;
  label: string;
  kind: "file" | "procedural";
  src?: string;
}

export const AUDIO_TRACKS: readonly AudioTrack[] = [
  {
    id: "last-christmas",
    label: "Last Christmas (Local MP3)",
    kind: "file",
    src: "/audio/Last Christmas.mp3",
  },
  {
    id: "ambient-celesta",
    label: "Winter Celesta (Built-in Ambient)",
    kind: "procedural",
  },
] as const;

export const AUDIO_VISUAL = {
  defaultMuted: true,
  defaultTrackId: "last-christmas",
  defaultVolume: 0.35,
  fadeMs: 650,
  storageKey: "merrymetrics.audio.pref",
} as const;

export const INTRO_VISUAL = {
  totalDurationMs: 4100,
  sessionKey: "merrymetrics.intro.played",
} as const;

export const CELEBRATION_VISUAL = {
  durationMs: 4800,
  toastDurationMs: 6500,
  ringMaxRadius: 0.22,
  burstParticleCount: 48,
} as const;

// Scientifically meaningful quantitative temperature scale
export const TEMPERATURE_SCALE = [
  { max: -10, color: "#60a5fa", label: "< -10°C" },
  { max: 0, color: "#38bdf8", label: "-10 to 0°C" },
  { max: 10, color: "#5eead4", label: "0 to 10°C" },
  { max: 20, color: "#f6cf83", label: "10 to 20°C" },
  { max: 28, color: "#fb923c", label: "20 to 28°C" },
  { max: Number.POSITIVE_INFINITY, color: "#ef4444", label: "> 28°C" },
] as const;

export const SNOWFALL_COLORS = {
  none: "#524653",
  light: "#bae6fd",
  moderate: "#7dd3fc",
  heavy: "#f1f5ff",
  missing: "#37303c",
} as const;

export const ANOMALY_SCALE = [
  { label: "< -2°C (much colder)", color: "#60a5fa" },
  { label: "-2 to -0.5°C (colder)", color: "#93c5fd" },
  { label: "-0.5 to +0.5°C (near avg)", color: "#cec7dc" },
  { label: "+0.5 to +2°C (warmer)", color: "#f6d58e" },
  { label: "> +2°C (much warmer)", color: "#f394a7" },
] as const;

export const PLAYBACK_SPEEDS = [
  { label: "0.5×", ms: 2400 },
  { label: "1×", ms: 1400 },
  { label: "2×", ms: 750 },
] as const;

export const HISTORICAL_YEARS_FALLBACK = [
  2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
] as const;

// Optional decorative route (explicitly labeled as non-measured seasonal illustration)
export const DECORATIVE_SANTA_ROUTE: Array<[number, number]> = [
  [66.5, 25.73], // Rovaniemi
  [55.75, 37.62], // Moscow
  [35.68, 139.65], // Tokyo
  [21.03, 105.85], // Hanoi
  [-33.87, 151.21], // Sydney
  [-36.85, 174.76], // Auckland
  [21.31, -157.86], // Honolulu
  [40.71, -74.01], // New York
  [51.51, -0.13], // London
  [48.86, 2.35], // Paris
  [64.15, -21.94], // Reykjavik
  [66.5, 25.73], // Back to Rovaniemi
];

export function detectDefaultQuality(): QualityPreset {
  if (typeof window === "undefined") return "medium";
  const narrow = window.innerWidth < 768;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (narrow) return "low";
  if (cores >= 8) return "high";
  return "medium";
}
