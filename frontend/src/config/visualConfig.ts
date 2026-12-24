/**
 * Centralized visual and graphics configuration for MerryMetrics.
 * Adjust colors, particle budgets, atmosphere, snow, starfield, camera motion,
 * celebration effects, and audio defaults here without touching WebGL shader logic.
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
  spaceBlack: "#030308",
  cosmicNavy: "#070914",
  oceanDark: "#14060D",
  deepBurgundy: "#280812",
  landDark: "#510B1C",
  rubyPrimary: "#C91836",
  rubyLight: "#FF3855",
  atmosphereRed: "#FF4567",
  champagne: "#F6CF83",
  champagneLight: "#FFE4AC",
  warmIvory: "#FFF1D6",
  snowWhite: "#F1F5FF",
  textPrimary: "#FFF8EB",
  textSecondary: "#B8B1BF",
  glassBackground: "#10101A",
  // Scientific quantitative accents (used strictly for legends/data clarity)
  iceDeep: "#3B82F6",
  iceBright: "#7DD3FC",
  mintCool: "#5EEAD4",
  amberWarm: "#F59E0B",
  emberHot: "#EF4444",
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
    shellDots: 6_400,
    stars: 2_800,
    snowFlakes: 110,
    maxDpr: 2.0,
    orbitalNodes: 44,
  },
  medium: {
    landParticles: 45_000,
    coastParticles: 9_000,
    shellDots: 4_000,
    stars: 1_800,
    snowFlakes: 70,
    maxDpr: 1.5,
    orbitalNodes: 30,
  },
  low: {
    landParticles: 20_000,
    coastParticles: 4_500,
    shellDots: 2_200,
    stars: 1_000,
    snowFlakes: 40,
    maxDpr: 1.25,
    orbitalNodes: 18,
  },
};

export const GLOBE_VISUAL = {
  radius: 1.0,
  shellRadius: 1.032,
  haloRadius: 1.24,
  oceanColor: PALETTE.oceanDark,
  landTintColor: PALETTE.landDark,
  deepShadowColor: "#08030A",
  rubyColor: PALETTE.rubyPrimary,
  rubyLightColor: PALETTE.rubyLight,
  atmosphereColor: PALETTE.atmosphereRed,
  atmosphereIntensity: 0.48,
  rimGoldColor: PALETTE.champagne,
  coastLineColor: "#F04064",
  borderLineColor: "#D93B5E",
  borderOpacityBase: 0.44,
  borderOpacityClose: 0.82,
  coastOpacityBase: 0.72,
  coastOpacityClose: 0.94,
  particleBaseSize: 0.0125,
  cameraDefaultDistance: 3.65, // Frames globe cleanly (~72-76% of desktop viewport height, zero nav overlap)
  cameraMinDistance: 1.48,
  cameraMaxDistance: 5.4,
  cameraFocusDistance: 2.15,
  cameraRegionalDistance: 2.45,
  cameraFov: 40,
  cameraTransitionMs: 1150,
  autoRotateSpeed: 0.045, // radians/sec (slow, elegant ~140s full orbit)
  defaultLat: 24,
  defaultLng: 18,
  selectedOffsetLng: 10, // Subtle frame shift so right glass panel never covers selected city
} as const;

export const MARKER_VISUAL = {
  defaultColor: PALETTE.champagne,
  celebratingColor: PALETTE.champagneLight,
  snowingColor: PALETTE.snowWhite,
  selectedColor: PALETTE.warmIvory,
  missingColor: "#6B6472",
  baseSize: 0.044, // Delicate orbital jewels when rendering ~200+ countries
  selectedSize: 0.115,
  surfaceOffset: 0.011,
} as const;

export const SNOW_VISUAL = {
  defaultIntensity: "low" as SnowIntensity,
  driftSpeedMultiplier: 1.0,
  maxOpacity: 0.58,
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

// Scientifically meaningful quantitative temperature scale (cool blue -> warm ivory/amber -> ember)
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
  { label: "< -2°C (much colder)", color: "#38bdf8" },
  { label: "-2 to -0.5°C (colder)", color: "#7dd3fc" },
  { label: "-0.5 to +0.5°C (near avg)", color: "#b8b1bf" },
  { label: "+0.5 to +2°C (warmer)", color: "#f6cf83" },
  { label: "> +2°C (much warmer)", color: "#ff4567" },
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
