import {
  ChevronLeft,
  ChevronRight,
  CloudSnow,
  Gift,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Thermometer,
  X,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import SnowOverlay from "./components/effects/SnowOverlay";
import EarthGlobe, {
  type EarthGlobeHandle,
} from "./components/globe/EarthGlobe";
import FloatingNav from "./components/layout/FloatingNav";
import ArcTimeline from "./components/time-machine/ArcTimeline";
import SettingsPopover from "./components/ui/SettingsPopover";
import CityDetailsPanel from "./components/weather/CityDetailsPanel";
import { FullscreenCityScene } from "./components/weather/CityScenePortal";
import CitySearchModal from "./components/weather/CitySearchModal";
import { resolveCityScene } from "./config/cityScenes";
import {
  ANOMALY_SCALE,
  CELEBRATION_VISUAL,
  detectDefaultQuality,
  GLOBE_VISUAL,
  HISTORICAL_YEARS_FALLBACK,
  MARKER_VISUAL,
  PALETTE,
  PLAYBACK_SPEEDS,
  SNOW_VISUAL,
  SNOWFALL_COLORS,
  TEMPERATURE_SCALE,
  type QualityPreset,
  type RegionalMetric,
  type SnowIntensity,
} from "./config/visualConfig";
import { useClock } from "./hooks/useClock";
import { useDataset } from "./hooks/useDataset";
import { useReducedMotion } from "./hooks/useReducedMotion";
import { loadAudioPref, soundscape } from "./services/audioService";
import type { EngineArc, EngineCityMarker } from "./three/ChristmasEarthEngine";
import type { AppRoute, TimeMachineMode } from "./types";
import {
  detectNewChristmasArrivals,
  getCurrentlyCelebratingKeys,
  type CelebrationEvent,
} from "./utils/celebration";
import {
  buildShakeDeck,
  type ShakeDiscovery,
  type SkyMood,
} from "./utils/shakeDiscovery";
import {
  formatPercent,
  formatSnowfall,
  formatTemp,
  formatUtcTimestamp,
  getSnowfallColor,
  getTemperatureColor,
} from "./utils/formatters";

const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage"));
const ComparePage = lazy(() => import("./pages/ComparePage"));

function getAnomalyColor(val: number | null | undefined): string {
  if (val === null || val === undefined) return MARKER_VISUAL.missingColor;
  if (val < -2) return "#38bdf8";
  if (val < -0.5) return "#7dd3fc";
  if (val <= 0.5) return "#b8b1bf";
  if (val <= 2) return "#f6cf83";
  return "#ff4567";
}

export default function App() {
  const { dataset, loading, error, reload } = useDataset();
  const reducedMotion = useReducedMotion();
  const globeRef = useRef<EarthGlobeHandle | null>(null);

  // Navigation & panels
  const [route, setRoute] = useState<AppRoute>("explore");
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Compare mode default: Ho Chi Minh City & Rovaniemi (if present)
  const [compareA, setCompareA] = useState("vn_ho_chi_minh_city");
  const [compareB, setCompareB] = useState("fi_rovaniemi");

  // Time Machine state
  const years = useMemo(() => {
    const list = dataset?.metadata.historical_year_range?.years;
    return list && list.length > 0 ? list : [...HISTORICAL_YEARS_FALLBACK];
  }, [dataset?.metadata.historical_year_range]);
  const [yearIndex, setYearIndex] = useState(years.length - 1);
  const [isPlayingHistory, setIsPlayingHistory] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(PLAYBACK_SPEEDS[1].ms);
  const [tmMode, setTmMode] = useState<TimeMachineMode>("temperature");
  const activeYear = years[Math.min(yearIndex, years.length - 1)];

  // Visual settings
  const [quality, setQuality] = useState<QualityPreset>(() =>
    detectDefaultQuality(),
  );
  const [snowIntensity, setSnowIntensity] = useState<SnowIntensity>(
    SNOW_VISUAL.defaultIntensity,
  );
  const [autoRotate, setAutoRotate] = useState<boolean>(!reducedMotion);
  const [regionalMetric, setRegionalMetric] = useState<RegionalMetric>("none");
  const [showSantaRoute, setShowSantaRoute] = useState(false);
  const [showShootingStars, setShowShootingStars] = useState(true);
  const [showCountryLabels, setShowCountryLabels] = useState(true);
  const [fps, setFps] = useState<number | null>(null);

  // Audio (muted by default)
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [audioTrackId, setAudioTrackId] = useState<string>(
    () => loadAudioPref().trackId,
  );
  const [musicVolume, setMusicVolume] = useState<number>(
    () => loadAudioPref().volume,
  );

  // Opening interactive 3D Snow Globe hero state (shake for surprises, click to zoom inside!)
  const [isSnowGlobeHero, setIsSnowGlobeHero] = useState(true);
  const [expandedSceneCityId, setExpandedSceneCityId] = useState<string | null>(
    null,
  );
  const [skyMood, setSkyMood] = useState<SkyMood>("twilight");
  const [crackLevel, setCrackLevel] = useState<0 | 1 | 2 | 3>(0);
  const [activeDiscovery, setActiveDiscovery] = useState<ShakeDiscovery | null>(
    null,
  );
  const [sealAnimKey, setSealAnimKey] = useState(0);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const shakeIdxRef = useRef(0);
  const lastMotionShakeRef = useRef(0);

  // Celebration engine state
  const seenCelebrationsRef = useRef<Set<string> | null>(null);
  const [celebrationToast, setCelebrationToast] =
    useState<CelebrationEvent | null>(null);
  const nowMinuteMs = useClock(30_000);

  // Keyboard shortcut Cmd/Ctrl+K for search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Time Machine playback timer
  useEffect(() => {
    if (route !== "time-machine" || !isPlayingHistory) return;
    const id = window.setInterval(() => {
      setYearIndex((prev) => (prev + 1) % years.length);
    }, speedMs);
    return () => window.clearInterval(id);
  }, [route, isPlayingHistory, speedMs, years.length]);

  // Seed already-celebrating cities on first load (no spam on startup), then detect new midnights
  const celebratingNowIds = useMemo(() => {
    if (!dataset) return new Set<string>();
    const map = getCurrentlyCelebratingKeys(
      dataset.cities.map((c) => ({
        city_id: c.city_id,
        city: c.city,
        country: c.country,
        timezone: c.timezone,
        lat: c.latitude,
        lng: c.longitude,
      })),
      nowMinuteMs,
    );
    return new Set(Array.from(map.values()).map((v) => v.city.city_id));
  }, [dataset, nowMinuteMs]);

  useEffect(() => {
    if (!dataset) return;
    const inputs = dataset.cities.map((c) => ({
      city_id: c.city_id,
      city: c.city,
      country: c.country,
      timezone: c.timezone,
      lat: c.latitude,
      lng: c.longitude,
    }));

    if (seenCelebrationsRef.current === null) {
      const initial = getCurrentlyCelebratingKeys(inputs, nowMinuteMs);
      seenCelebrationsRef.current = new Set(initial.keys());
      return;
    }

    const { event, nextSeenKeys } = detectNewChristmasArrivals(
      inputs,
      seenCelebrationsRef.current,
      nowMinuteMs,
    );
    seenCelebrationsRef.current = nextSeenKeys;
    if (event) {
      setCelebrationToast(event);
      for (const c of event.cities.slice(0, 5)) {
        globeRef.current?.triggerCelebration(c.lat, c.lng);
      }
      window.setTimeout(
        () => setCelebrationToast(null),
        CELEBRATION_VISUAL.toastDurationMs,
      );
    }
  }, [dataset, nowMinuteMs]);

  // Build quick lookup maps
  const currentByCity = useMemo(
    () => new Map((dataset?.currentWeather ?? []).map((w) => [w.city_id, w])),
    [dataset?.currentWeather],
  );
  const histStatByCity = useMemo(
    () =>
      new Map(
        (dataset?.analytics.city_historical_stats ?? []).map((s) => [
          s.city_id,
          s,
        ]),
      ),
    [dataset?.analytics.city_historical_stats],
  );
  const forecastByCity = useMemo(
    () => new Map((dataset?.forecast.records ?? []).map((f) => [f.city_id, f])),
    [dataset?.forecast.records],
  );
  const histByCityYear = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<typeof dataset>["historicalWeather"][number]
    >();
    for (const r of dataset?.historicalWeather ?? []) {
      map.set(`${r.city_id}::${r.year}`, r);
    }
    return map;
  }, [dataset?.historicalWeather]);
  const anomalyByCity = useMemo(
    () =>
      new Map(
        (dataset?.analytics.forecast_vs_baseline ?? []).map((r) => [
          r.city_id,
          r,
        ]),
      ),
    [dataset?.analytics.forecast_vs_baseline],
  );

  // Project markers for Three.js engine
  const markers: EngineCityMarker[] = useMemo(() => {
    if (!dataset) return [];
    const inCompare = route === "compare";
    const inTm = route === "time-machine";

    return dataset.cities.map((city): EngineCityMarker => {
      const isSelected =
        city.city_id === selectedCityId ||
        (inCompare && (city.city_id === compareA || city.city_id === compareB));
      const isCelebrating = celebratingNowIds.has(city.city_id);

      let color: string;
      let isSnowing = false;
      let tooltipPrimary: string;
      let tooltipSecondary: string;

      if (inTm) {
        const h = histByCityYear.get(`${city.city_id}::${activeYear}`);
        if (tmMode === "temperature") {
          color = getTemperatureColor(h?.temp_mean);
          tooltipPrimary = formatTemp(h?.temp_mean);
          tooltipSecondary = `Dec 25, ${activeYear}`;
        } else {
          color = getSnowfallColor(h?.snowfall_sum);
          isSnowing = (h?.snowfall_sum ?? 0) > 0;
          tooltipPrimary = formatSnowfall(h?.snowfall_sum, 1);
          tooltipSecondary = `Snowfall ${activeYear}`;
        }
      } else {
        const w = currentByCity.get(city.city_id);
        isSnowing = (w?.snowfall ?? 0) > 0;
        color = isCelebrating
          ? MARKER_VISUAL.celebratingColor
          : isSnowing
            ? MARKER_VISUAL.snowingColor
            : getTemperatureColor(w?.temperature);
        tooltipPrimary = formatTemp(w?.temperature);
        tooltipSecondary = isCelebrating
          ? "Merry Christmas!"
          : (w?.weather_description ?? "Unavailable");
      }

      if (isSelected) color = MARKER_VISUAL.selectedColor;

      // Optional regional 3D column real metric value
      let columnValue: number | null = null;
      let columnColor: string | undefined;
      if (regionalMetric === "current_temp") {
        columnValue = currentByCity.get(city.city_id)?.temperature ?? null;
        columnColor = getTemperatureColor(columnValue);
      } else if (regionalMetric === "historical_mean") {
        columnValue =
          histStatByCity.get(city.city_id)?.mean_christmas_temp ?? null;
        columnColor = getTemperatureColor(columnValue);
      } else if (regionalMetric === "historical_snowfall") {
        const freq =
          histStatByCity.get(city.city_id)?.snowfall_frequency ?? null;
        columnValue = freq !== null ? freq * 100 : null;
        columnColor = PALETTE.snowWhite;
      } else if (regionalMetric === "forecast_anomaly") {
        columnValue = anomalyByCity.get(city.city_id)?.anomaly_celsius ?? null;
        columnColor = getAnomalyColor(columnValue);
      }

      return {
        city_id: city.city_id,
        city: city.city,
        country: city.country,
        lat: city.latitude,
        lng: city.longitude,
        color,
        size: isSelected
          ? MARKER_VISUAL.selectedSize
          : isCelebrating
            ? MARKER_VISUAL.baseSize * 1.25
            : MARKER_VISUAL.baseSize,
        isSelected,
        isCelebrating,
        isSnowing,
        columnValue,
        columnColor,
        tooltipPrimary,
        tooltipSecondary,
      };
    });
  }, [
    dataset,
    route,
    selectedCityId,
    compareA,
    compareB,
    celebratingNowIds,
    histByCityYear,
    activeYear,
    tmMode,
    currentByCity,
    histStatByCity,
    anomalyByCity,
    regionalMetric,
  ]);

  // Great-circle arc for Compare mode
  const arcs: EngineArc[] = useMemo(() => {
    if (!dataset || route !== "compare") return [];
    const a = dataset.cities.find((c) => c.city_id === compareA);
    const b = dataset.cities.find((c) => c.city_id === compareB);
    if (!a || !b || a.city_id === b.city_id) return [];
    return [
      {
        id: `${a.city_id}-${b.city_id}`,
        latA: a.latitude,
        lngA: a.longitude,
        latB: b.latitude,
        lngB: b.longitude,
        color: PALETTE.champagne,
        pulseColor: PALETTE.warmIvory,
        opacity: 0.9,
        speed: 0.34,
        altitudeBoost: 0.3,
      },
    ];
  }, [dataset, route, compareA, compareB]);

  // Handlers
  const handleSelectCity = useCallback(
    (cityId: string, shouldFocus = true) => {
      setSelectedCityId(cityId);
      setAutoRotate(false);
      if (shouldFocus && dataset) {
        const city = dataset.cities.find((c) => c.city_id === cityId);
        if (city) {
          const isMobile =
            typeof window !== "undefined" && window.innerWidth < 768;
          const focusLat = isMobile
            ? Math.max(-75, city.latitude - 16)
            : city.latitude;
          const focusDist = isMobile
            ? 3.1
            : route === "time-machine"
              ? GLOBE_VISUAL.cameraFocusDistance
              : regionalMetric !== "none"
                ? GLOBE_VISUAL.cameraRegionalDistance
                : GLOBE_VISUAL.cameraFocusDistance;
          const lngOff =
            isMobile || route === "time-machine"
              ? 0
              : GLOBE_VISUAL.selectedOffsetLng;
          globeRef.current?.focusLatLng(
            focusLat,
            city.longitude,
            focusDist,
            lngOff,
          );
        }
      }
    },
    [dataset, route, regionalMetric],
  );

  const handleNavigate = useCallback(
    (next: AppRoute) => {
      setIsSnowGlobeHero(false);
      setExpandedSceneCityId(null);
      setRoute(next);
      setSettingsOpen(false);
      if (next === "compare" && dataset) {
        const a = dataset.cities.find((c) => c.city_id === compareA);
        const b = dataset.cities.find((c) => c.city_id === compareB);
        if (a && b) {
          const midLat = (a.latitude + b.latitude) * 0.5 - 12;
          const midLng = (a.longitude + b.longitude) * 0.5;
          globeRef.current?.focusLatLng(midLat, midLng, 3.65, 0);
        }
      }
      if (next !== "time-machine") {
        setIsPlayingHistory(false);
      }
    },
    [dataset, compareA, compareB],
  );

  const handleToggleMusic = useCallback(async () => {
    if (audioEnabled) {
      soundscape.stop();
      setAudioEnabled(false);
    } else {
      const ok = await soundscape.start(musicVolume, audioTrackId);
      setAudioEnabled(ok);
    }
  }, [audioEnabled, musicVolume, audioTrackId]);

  const handleTrackChange = useCallback(async (trackId: string) => {
    setAudioTrackId(trackId);
    await soundscape.setTrack(trackId);
  }, []);

  const handleVolumeChange = useCallback((v: number) => {
    setMusicVolume(v);
    soundscape.setVolume(v);
  }, []);

  const handlePreviewMagic = useCallback(() => {
    if (!dataset) return;
    const target =
      dataset.cities.find((c) => c.city_id === selectedCityId) ??
      dataset.cities.find((c) => c.city_id === "fi_rovaniemi") ??
      dataset.cities[0];
    if (!target) return;
    globeRef.current?.focusLatLng(
      target.latitude,
      target.longitude,
      GLOBE_VISUAL.cameraFocusDistance,
      0,
    );
    window.setTimeout(() => {
      globeRef.current?.triggerCelebration(target.latitude, target.longitude);
    }, 550);
    setCelebrationToast({
      id: `preview-${Date.now()}`,
      year: new Date().getUTCFullYear(),
      cities: [
        {
          city_id: target.city_id,
          city: target.city,
          country: target.country,
          timezone: target.timezone,
          lat: target.latitude,
          lng: target.longitude,
        },
      ],
      title: `Preview: Merry Christmas, ${target.city}!`,
      subtitle:
        "Previewing the midnight arrival celebration (actual local clock unchanged).",
    });
    window.setTimeout(
      () => setCelebrationToast(null),
      CELEBRATION_VISUAL.toastDurationMs,
    );
  }, [dataset, selectedCityId]);

  const handleEnterSnowGlobe = useCallback(() => {
    setIsSnowGlobeHero(false);
    setActiveDiscovery(null);
  }, []);

  const handleReturnToSnowGlobe = useCallback(() => {
    setExpandedSceneCityId(null);
    setSelectedCityId(null);
    setSettingsOpen(false);
    setCrackLevel(0);
    setActiveDiscovery(null);
    setSkyMood("twilight");
    setRoute("explore");
    setIsSnowGlobeHero(true);
  }, []);

  const shakeDeck = useMemo(
    () => (dataset ? buildShakeDeck(dataset) : []),
    [dataset],
  );

  const handleShakeSnowGlobe = useCallback(
    (nextCrack: 0 | 1 | 2 | 3) => {
      setCrackLevel(nextCrack);
      if (nextCrack === 3) {
        soundscape.playGlassEffect("shatter");
        navigator.vibrate?.([40, 25, 70]);
        return;
      }
      if (nextCrack >= 1) {
        soundscape.playGlassEffect("crack");
        navigator.vibrate?.(35);
      } else {
        soundscape.playSleighChime();
        navigator.vibrate?.(20);
      }
      if (shakeDeck.length === 0) return;
      const item = shakeDeck[shakeIdxRef.current % shakeDeck.length];
      shakeIdxRef.current += 1;
      setActiveDiscovery(item);
      setSkyMood(item.skyMood);
      setSealAnimKey((k) => k + 1);
      globeRef.current?.focusLatLng(
        item.city.latitude,
        item.city.longitude,
        5.4,
        0,
      );
    },
    [shakeDeck],
  );

  const handleShatterSnowGlobe = useCallback(() => {
    window.setTimeout(() => {
      setIsSnowGlobeHero(false);
      setActiveDiscovery(null);
      setCrackLevel(0);
      setCelebrationToast({
        id: `shatter-${Date.now()}`,
        year: new Date().getUTCFullYear(),
        cities: [],
        title: "Oops, shattered the glass!",
        subtitle:
          "Welcome right inside all 245 cities. Tap the gift icon anytime to rebuild the globe.",
      });
      window.setTimeout(
        () => setCelebrationToast(null),
        CELEBRATION_VISUAL.toastDurationMs,
      );
    }, 340);
  }, []);

  const handleToggleMotion = useCallback(async () => {
    if (motionEnabled) {
      setMotionEnabled(false);
      return;
    }
    try {
      const DME = window.DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<"granted" | "denied">;
      };
      if (typeof DME?.requestPermission === "function") {
        const res = await DME.requestPermission();
        if (res !== "granted") return;
      }
      setMotionEnabled(true);
    } catch {
      // DeviceMotion unavailable or denied
    }
  }, [motionEnabled]);

  useEffect(() => {
    if (!motionEnabled || !isSnowGlobeHero) return;
    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);
      const now = Date.now();
      if (mag > 21 && now - lastMotionShakeRef.current > 900) {
        lastMotionShakeRef.current = now;
        globeRef.current?.triggerShake(mag > 28);
      }
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [motionEnabled, isSnowGlobeHero]);

  const handleStepSceneCity = useCallback(
    (delta: 1 | -1) => {
      if (!dataset || dataset.cities.length === 0) return;
      const idx = dataset.cities.findIndex(
        (c) => c.city_id === expandedSceneCityId,
      );
      const nextIdx =
        idx < 0
          ? 0
          : (idx + delta + dataset.cities.length) % dataset.cities.length;
      const nextCity = dataset.cities[nextIdx];
      setSelectedCityId(nextCity.city_id);
      setExpandedSceneCityId(nextCity.city_id);
      globeRef.current?.focusLatLng(
        nextCity.latitude,
        nextCity.longitude,
        GLOBE_VISUAL.cameraFocusDistance,
      );
    },
    [dataset, expandedSceneCityId],
  );

  // Global stats for restrained bottom-left strip
  const globalStats = useMemo(() => {
    if (!dataset) return null;
    const temps = dataset.currentWeather
      .map((w) => w.temperature)
      .filter((v): v is number => v !== null);
    const avg =
      temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
    return {
      tracked: dataset.cities.length,
      snowing: dataset.analytics.currently_snowing.length,
      celebrating: celebratingNowIds.size,
      avgTemp: avg,
    };
  }, [dataset, celebratingNowIds]);

  const selectedCity =
    dataset?.cities.find((c) => c.city_id === selectedCityId) ?? null;
  const expandedSceneCity =
    dataset?.cities.find((c) => c.city_id === expandedSceneCityId) ?? null;

  // Time Machine summary for active year
  const tmSummary = useMemo(() => {
    if (!dataset) return null;
    const rows = dataset.historicalWeather.filter((r) => r.year === activeYear);
    const validTemps = rows
      .map((r) => r.temp_mean)
      .filter((v): v is number => v !== null);
    const avg =
      validTemps.length > 0
        ? validTemps.reduce((a, b) => a + b, 0) / validTemps.length
        : null;
    const validSnow = rows.filter((r) => r.snowfall_sum !== null);
    const snowDays = validSnow.filter((r) => (r.snowfall_sum ?? 0) > 0).length;
    return {
      count: rows.length,
      avg,
      snowDays,
      snowValid: validSnow.length,
    };
  }, [dataset, activeYear]);

  return (
    <div className="relative min-h-screen w-full overflow-hidden text-[var(--text-primary)]">
      {/* Silky GPU-composited sky mood cross-fade layers (above body background, below globe) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 mm-sky-hero transition-opacity duration-1000 ${
          isSnowGlobeHero && skyMood === "twilight"
            ? "opacity-100"
            : "opacity-0"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 mm-sky-aurora transition-opacity duration-1000 ${
          isSnowGlobeHero && skyMood === "aurora" ? "opacity-100" : "opacity-0"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 mm-sky-tropical transition-opacity duration-1000 ${
          isSnowGlobeHero && skyMood === "tropical"
            ? "opacity-100"
            : "opacity-0"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 mm-sky-explore transition-opacity duration-1000 ${
          !isSnowGlobeHero ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Persistent full-viewport 3D Christmas Earth */}
      {!loading && !error && dataset && (
        <EarthGlobe
          ref={globeRef}
          markers={markers}
          arcs={arcs}
          showRegionalColumns={regionalMetric !== "none"}
          quality={quality}
          reducedMotion={reducedMotion}
          autoRotate={autoRotate && route !== "analytics"}
          showShootingStars={showShootingStars && route !== "analytics"}
          showSantaRoute={showSantaRoute}
          showCountryLabels={showCountryLabels && route !== "analytics"}
          snowGlobeHero={isSnowGlobeHero}
          onSelectCity={(cid) => {
            setIsSnowGlobeHero(false);
            handleSelectCity(cid, route !== "time-machine");
          }}
          onEnterSnowGlobe={handleEnterSnowGlobe}
          onShakeSnowGlobe={handleShakeSnowGlobe}
          onShatterSnowGlobe={handleShatterSnowGlobe}
          onFpsSample={setFps}
        />
      )}

      {/* Decorative 3-layer ambient snow */}
      <SnowOverlay
        intensity={snowIntensity}
        quality={quality}
        reducedMotion={reducedMotion}
        subtle={route === "analytics"}
      />

      {/* Minimal floating top & mobile navigation (hidden during Snow Globe hero) */}
      {!loading && !error && dataset && !isSnowGlobeHero && (
        <FloatingNav
          activeRoute={route}
          onNavigate={handleNavigate}
          onOpenSearch={() => setSearchOpen(true)}
          musicEnabled={audioEnabled}
          onToggleMusic={handleToggleMusic}
          settingsOpen={settingsOpen}
          onToggleSettings={() => setSettingsOpen((v) => !v)}
        />
      )}

      {/* Loading & Error states (real status only, zero fake percentages) */}
      {loading && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
          <div className="font-display text-3xl text-[var(--warm-ivory)]">
            MerryMetrics
          </div>
          <p className="text-xs tracking-wide">
            Loading verified weather datasets…
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6">
          <div className="mm-glass max-w-md space-y-3 p-6 text-sm">
            <h2 className="font-display text-2xl text-[var(--ruby-light)]">
              Unable to load datasets
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">{error}</p>
            <button type="button" onClick={reload} className="mm-btn">
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Interactive 3D Snow Globe Hero overlay — joyful storybook style */}
      {!loading && !error && dataset && isSnowGlobeHero && (
        <div
          role="region"
          aria-label="MerryMetrics interactive snow globe entrance"
          className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between py-6 px-5 sm:py-7 sm:px-8"
        >
          {/* Minimal centered wordmark */}
          <div className="text-center mm-fade-up">
            <h1 className="font-display text-4xl font-semibold italic tracking-[0.02em] text-white drop-shadow-[0_2px_16px_rgba(32,26,82,0.45)] sm:text-5xl">
              MerryMetrics
            </h1>
          </div>

          {/* Cute scalloped "25. Dec" sticker seal pinned cleanly to upper-right glass rim */}
          <div
            className="pointer-events-none fixed left-1/2 top-1/2"
            style={{
              transform:
                "translate(min(148px, 26vw), calc(-1 * min(215px, 25vh)))",
            }}
          >
            <button
              key={sealAnimKey}
              type="button"
              onClick={handleEnterSnowGlobe}
              aria-label="25 December — click to enter the snow globe"
              className={`pointer-events-auto relative flex h-16 w-16 items-center justify-center cursor-pointer transition-transform duration-300 hover:scale-110 sm:h-20 sm:w-20 ${
                sealAnimKey > 0 ? "mm-seal-flip" : "rotate-12"
              }`}
            >
              <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 h-full w-full drop-shadow-[0_6px_14px_rgba(24,20,72,0.38)]"
                aria-hidden="true"
              >
                <path
                  d="M50 3 L58 10 L69 7 L74 17 L85 18 L86 29 L96 35 L92 46 L99 55 L91 63 L93 74 L83 79 L80 90 L69 90 L61 98 L50 93 L39 98 L31 90 L20 90 L17 79 L7 74 L9 63 L1 55 L8 46 L4 35 L14 29 L15 18 L26 17 L31 7 L42 10 Z"
                  fill={
                    skyMood === "aurora"
                      ? "#0F5E63"
                      : skyMood === "tropical"
                        ? "#B83B5E"
                        : "#1D3E8F"
                  }
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
              </svg>
              <span className="relative z-10 flex flex-col items-center leading-none text-white">
                <span className="text-lg font-extrabold tabular-nums sm:text-2xl">
                  25.
                </span>
                <span className="text-[10px] font-semibold tracking-wide sm:text-[11px]">
                  Dec
                </span>
                {activeDiscovery && (
                  <span className="mt-0.5 text-[8px] font-bold tabular-nums text-white/85">
                    {activeDiscovery.year}
                  </span>
                )}
              </span>
            </button>
          </div>

          {/* Compact floating surprise discovery card revealed when shaking */}
          {activeDiscovery && (
            <div className="pointer-events-auto mm-glass mm-fade-up fixed left-4 bottom-28 z-30 w-[268px] p-3.5 text-left sm:left-8 sm:bottom-16 sm:w-[292px]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[9px] uppercase tracking-[0.18em] text-[var(--champagne)]">
                    {activeDiscovery.highlightTag} · {activeDiscovery.year}
                  </div>
                  <div className="font-display text-2xl font-semibold leading-tight text-[var(--warm-ivory)]">
                    {activeDiscovery.city.city}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    {activeDiscovery.city.country}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDiscovery(null)}
                  aria-label="Dismiss discovery"
                  className="text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-2 border-t border-white/10 pt-2 text-[11px] tabular-nums">
                <span className="text-lg font-semibold text-[var(--champagne-light)]">
                  {formatTemp(activeDiscovery.current?.temperature)}
                </span>
                <span className="text-[var(--text-secondary)]">
                  Dec 25 avg{" "}
                  <strong className="text-[var(--warm-ivory)]">
                    {formatTemp(activeDiscovery.histStat?.mean_christmas_temp)}
                  </strong>{" "}
                  · Snow{" "}
                  <strong className="text-[var(--snow-white)]">
                    {formatPercent(
                      activeDiscovery.histStat?.snowfall_frequency,
                      0,
                    )}
                  </strong>
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[var(--text-secondary)]">
                  {activeDiscovery.year}: {activeDiscovery.yearSnowCount}/
                  {dataset.cities.length} snowed
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const cid = activeDiscovery.city.city_id;
                    setIsSnowGlobeHero(false);
                    setActiveDiscovery(null);
                    setSelectedCityId(cid);
                    setExpandedSceneCityId(cid);
                  }}
                  className="rounded-full border border-[rgba(246,213,142,0.45)] bg-[rgba(246,213,142,0.16)] px-2.5 py-1 text-[10px] font-medium text-[var(--champagne-light)] cursor-pointer hover:bg-[rgba(246,213,142,0.28)]"
                >
                  View scene
                </button>
              </div>
            </div>
          )}

          {/* Subtle crack hint when the visitor shakes vigorously */}
          {crackLevel >= 1 && crackLevel <= 2 && (
            <div className="fixed left-1/2 bottom-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md mm-fade-up sm:bottom-16">
              {crackLevel === 1
                ? "Ooh, a tiny crack! Shake again for another surprise…"
                : "One more big shake to shatter the glass!"}
            </div>
          )}

          {/* Bottom quiet whisper bar matching storybook snow-globe aesthetic */}
          <div className="relative flex w-full flex-col items-center gap-3 mm-fade-up sm:flex-row sm:items-end sm:justify-between">
            <span className="hidden sm:inline text-[11px] font-medium text-white/75">
              MerryMetrics · Open-Meteo
            </span>

            <button
              type="button"
              onClick={handleEnterSnowGlobe}
              className="pointer-events-auto flex flex-col items-center gap-0.5 text-center cursor-pointer transition-opacity hover:opacity-100 opacity-90 sm:absolute sm:left-1/2 sm:-translate-x-1/2"
            >
              <span className="text-xs font-medium text-white/85 drop-shadow-[0_1px_6px_rgba(24,20,72,0.45)]">
                MerryMetrics · 245 Cities Worldwide
              </span>
              <span className="text-[11px] text-white/70 underline decoration-white/35 underline-offset-4">
                Drag to shake · Click the snow globe to explore
              </span>
            </button>

            <div className="pointer-events-auto flex items-center gap-2 sm:ml-auto">
              <button
                type="button"
                onClick={() => globeRef.current?.triggerShake(crackLevel >= 2)}
                className="flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md cursor-pointer transition-all hover:bg-white/25 active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--champagne-light)]" />
                Shake
              </button>

              {typeof window !== "undefined" &&
                "DeviceMotionEvent" in window && (
                  <button
                    type="button"
                    onClick={handleToggleMotion}
                    aria-pressed={motionEnabled}
                    className={`hidden sm:inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md cursor-pointer transition-colors ${
                      motionEnabled
                        ? "border-[var(--champagne)] bg-[rgba(246,213,142,0.22)] text-white"
                        : "border-white/20 bg-white/10 text-white/80 hover:bg-white/20"
                    }`}
                    title="Enable phone shake detection"
                  >
                    Motion
                  </button>
                )}

              <button
                type="button"
                onClick={handleToggleMusic}
                aria-label={audioEnabled ? "Mute sound" : "Enable sound"}
                className="flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md cursor-pointer transition-colors hover:bg-white/20"
              >
                <span>Sound</span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-4 w-7 items-center rounded-full border border-white/50 transition-colors ${
                    audioEnabled ? "bg-white/40" : "bg-transparent"
                  }`}
                >
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                      audioEnabled ? "translate-x-3.5" : "translate-x-0.5"
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Celebration Toast Notification */}
      {celebrationToast && (
        <div
          role="status"
          aria-live="polite"
          className="mm-glass mm-fade-up fixed left-1/2 top-20 z-40 -translate-x-1/2 px-5 py-3 text-center border border-[rgba(246,207,131,0.45)]"
        >
          <div className="flex items-center justify-center gap-2 font-display text-xl text-[var(--champagne-light)]">
            <Sparkles className="h-4 w-4 text-[var(--champagne)]" />
            {celebrationToast.title}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {celebrationToast.subtitle}
          </div>
        </div>
      )}

      {/* EXPLORE MODE overlays (hidden during Snow Globe hero) */}
      {!loading &&
        !error &&
        dataset &&
        !isSnowGlobeHero &&
        route === "explore" && (
          <>
            {/* Restrained bottom-left stats strip */}
            {globalStats && (
              <div className="mm-glass-soft fixed bottom-20 left-4 z-20 hidden sm:flex items-center gap-5 px-4 py-2.5 text-xs md:bottom-6 md:left-6">
                <div>
                  <div className="text-[9px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                    Cities
                  </div>
                  <div className="tabular-nums font-semibold text-[var(--warm-ivory)]">
                    {globalStats.tracked}
                  </div>
                </div>
                <div className="h-6 w-px bg-[rgba(255,241,214,0.1)]" />
                <div>
                  <div className="text-[9px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                    Snowing
                  </div>
                  <div className="tabular-nums font-semibold text-[var(--snow-white)]">
                    {globalStats.snowing}
                  </div>
                </div>
                <div className="h-6 w-px bg-[rgba(255,241,214,0.1)]" />
                <div>
                  <div className="text-[9px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                    Dec 25 Now
                  </div>
                  <div className="tabular-nums font-semibold text-[var(--champagne-light)]">
                    {globalStats.celebrating}
                  </div>
                </div>
                <div className="h-6 w-px bg-[rgba(255,241,214,0.1)]" />
                <div>
                  <div className="text-[9px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                    Tracked Avg
                  </div>
                  <div className="tabular-nums font-semibold text-[var(--warm-ivory)]">
                    {formatTemp(globalStats.avgTemp)}
                  </div>
                </div>
              </div>
            )}

            {/* Subtle attribution / freshness line (desktop bottom center) */}
            <div className="pointer-events-none fixed bottom-6 left-1/2 z-10 hidden -translate-x-1/2 xl:block text-[10px] tracking-wide text-[var(--text-secondary)]/85 drop-shadow-[0_1px_6px_rgba(14,12,30,0.92)]">
              Updated{" "}
              {formatUtcTimestamp(
                dataset.metadata.data_freshness.latest_observed_at,
              )}{" "}
              · Open-Meteo (CC BY 4.0) · Natural Earth
            </div>

            {/* Regional 3D column legend if enabled */}
            {regionalMetric !== "none" && (
              <div className="mm-glass-soft fixed left-4 top-20 z-20 hidden sm:block px-3.5 py-2.5 text-[10px] text-[var(--text-secondary)] md:left-6">
                <div className="uppercase tracking-[0.16em] text-[var(--champagne)] mb-1">
                  3D Columns:{" "}
                  {regionalMetric === "current_temp"
                    ? "Current Temp (°C)"
                    : regionalMetric === "historical_mean"
                      ? "Hist. Dec 25 Mean (°C)"
                      : regionalMetric === "historical_snowfall"
                        ? "Snowfall Freq (%)"
                        : "Forecast Anomaly (°C)"}
                </div>
                <div className="flex flex-wrap gap-2">
                  {regionalMetric === "forecast_anomaly"
                    ? ANOMALY_SCALE.map((b) => (
                        <span
                          key={b.label}
                          className="inline-flex items-center gap-1"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: b.color }}
                          />
                          {b.label}
                        </span>
                      ))
                    : regionalMetric === "historical_snowfall"
                      ? "Height proportional to % of valid Dec 25 dates with snowfall > 0 cm"
                      : TEMPERATURE_SCALE.map((b) => (
                          <span
                            key={b.label}
                            className="inline-flex items-center gap-1"
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: b.color }}
                            />
                            {b.label}
                          </span>
                        ))}
                </div>
              </div>
            )}

            {/* City details panel (when a city is selected) */}
            {selectedCity && (
              <CityDetailsPanel
                city={selectedCity}
                current={currentByCity.get(selectedCity.city_id) ?? null}
                histStat={histStatByCity.get(selectedCity.city_id) ?? null}
                forecast={forecastByCity.get(selectedCity.city_id) ?? null}
                forecastStatus={dataset.forecast.status}
                onCompare={(id) => {
                  setCompareA(id);
                  setCompareB(
                    id === "fi_rovaniemi"
                      ? "vn_ho_chi_minh_city"
                      : "fi_rovaniemi",
                  );
                  handleNavigate("compare");
                }}
                onOpenHistory={() => handleNavigate("time-machine")}
                onExpandScene={() =>
                  setExpandedSceneCityId(selectedCity.city_id)
                }
                onClose={() => setSelectedCityId(null)}
              />
            )}
          </>
        )}

      {/* TIME MACHINE — curved starry arc timeline (inspired by snow-globe advent stories) */}
      {!loading && !error && dataset && route === "time-machine" && (
        <>
          <section
            aria-label="Christmas Time Machine controls"
            className="fixed inset-x-3 bottom-20 z-20 mx-auto max-w-2xl space-y-1.5 md:bottom-5"
          >
            {/* Delicate curved arc directly over the twilight horizon */}
            <ArcTimeline
              years={years}
              activeIndex={yearIndex}
              onSelectIndex={(idx) => {
                setIsPlayingHistory(false);
                setYearIndex(idx);
              }}
            />

            {/* Screen-reader / keyboard synced range */}
            <input
              type="range"
              min={0}
              max={years.length - 1}
              step={1}
              value={yearIndex}
              onChange={(e) => {
                setIsPlayingHistory(false);
                setYearIndex(Number(e.target.value));
              }}
              aria-label="Select historical year"
              className="sr-only"
            />

            {/* Compact frosted control pill */}
            <div className="mm-glass mm-fade-up flex flex-col gap-2.5 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="mm-icon-btn !h-8 !w-8 shrink-0"
                    aria-label="Previous year"
                    disabled={yearIndex === 0}
                    onClick={() => {
                      setIsPlayingHistory(false);
                      setYearIndex((i) => Math.max(0, i - 1));
                    }}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="mm-btn mm-btn-primary !px-3.5 !py-1.5 text-xs shrink-0"
                    onClick={() => setIsPlayingHistory((p) => !p)}
                  >
                    {isPlayingHistory ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> Play
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="mm-icon-btn !h-8 !w-8 shrink-0"
                    aria-label="Next year"
                    disabled={yearIndex === years.length - 1}
                    onClick={() => {
                      setIsPlayingHistory(false);
                      setYearIndex((i) => Math.min(years.length - 1, i + 1));
                    }}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <div className="ml-1 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-semibold tabular-nums text-[var(--champagne-light)]">
                      {activeYear}
                    </span>
                    <span className="hidden sm:inline text-[10px] uppercase tracking-[0.18em] text-[var(--text-secondary)]">
                      Dec 25 · ERA5
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-0.5 rounded-full border border-[rgba(255,244,224,0.14)] bg-[rgba(20,18,36,0.55)] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTmMode("temperature")}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 cursor-pointer transition-colors ${
                        tmMode === "temperature"
                          ? "bg-[rgba(228,109,133,0.34)] text-[var(--champagne-light)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      <Thermometer className="h-3 w-3" />
                      Temp
                    </button>
                    <button
                      type="button"
                      onClick={() => setTmMode("snowfall")}
                      className={`flex items-center gap-1 rounded-full px-2.5 py-1 cursor-pointer transition-colors ${
                        tmMode === "snowfall"
                          ? "bg-[rgba(228,109,133,0.34)] text-[var(--champagne-light)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      <CloudSnow className="h-3 w-3" />
                      Snow
                    </button>
                  </div>
                  <select
                    value={speedMs}
                    onChange={(e) => setSpeedMs(Number(e.target.value))}
                    aria-label="Playback speed"
                    className="mm-select !w-auto !py-1 text-xs hidden sm:block"
                  >
                    {PLAYBACK_SPEEDS.map((s) => (
                      <option key={s.label} value={s.ms}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="mm-icon-btn !h-8 !w-8 shrink-0 hidden sm:inline-flex"
                    aria-label="Reset timeline"
                    onClick={() => {
                      setIsPlayingHistory(false);
                      setYearIndex(0);
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(255,244,224,0.1)] pt-2 text-[10px] text-[var(--text-secondary)]">
                <div className="flex flex-wrap items-center gap-2.5">
                  {tmMode === "temperature" ? (
                    TEMPERATURE_SCALE.map((b) => (
                      <span
                        key={b.label}
                        className="inline-flex items-center gap-1"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: b.color }}
                        />
                        {b.label}
                      </span>
                    ))
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: SNOWFALL_COLORS.none }}
                        />
                        0 cm
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: SNOWFALL_COLORS.light }}
                        />
                        &lt; 1 cm
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: SNOWFALL_COLORS.moderate }}
                        />
                        1–5 cm
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: SNOWFALL_COLORS.heavy }}
                        />
                        &ge; 5 cm
                      </span>
                    </>
                  )}
                </div>
                {tmSummary && (
                  <span className="tabular-nums text-[var(--warm-ivory)]">
                    Avg {formatTemp(tmSummary.avg)} · Snow {tmSummary.snowDays}/
                    {tmSummary.snowValid} (
                    {formatPercent(
                      tmSummary.snowValid > 0
                        ? tmSummary.snowDays / tmSummary.snowValid
                        : null,
                      0,
                    )}
                    )
                  </span>
                )}
              </div>
            </div>
          </section>

          {selectedCity && (
            <CityDetailsPanel
              city={selectedCity}
              current={currentByCity.get(selectedCity.city_id) ?? null}
              histStat={histStatByCity.get(selectedCity.city_id) ?? null}
              forecast={forecastByCity.get(selectedCity.city_id) ?? null}
              forecastStatus={dataset.forecast.status}
              selectedHistoricalYear={activeYear}
              historicalRow={
                histByCityYear.get(`${selectedCity.city_id}::${activeYear}`) ??
                null
              }
              onCompare={(id) => {
                setCompareA(id);
                handleNavigate("compare");
              }}
              onOpenHistory={() => {}}
              onExpandScene={() => setExpandedSceneCityId(selectedCity.city_id)}
              onClose={() => setSelectedCityId(null)}
            />
          )}
        </>
      )}

      {/* COMPARE MODE overlay */}
      {!loading && !error && dataset && route === "compare" && (
        <Suspense fallback={null}>
          <ComparePage
            dataset={dataset}
            cityAId={compareA}
            cityBId={compareB}
            onChangeCityA={setCompareA}
            onChangeCityB={setCompareB}
            onClose={() => handleNavigate("explore")}
          />
        </Suspense>
      )}

      {/* ANALYTICS DASHBOARD overlay */}
      {!loading && !error && dataset && route === "analytics" && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-20 flex items-center justify-center bg-[rgba(4,4,10,0.8)] text-xs text-[var(--text-secondary)]">
              Loading observatory…
            </div>
          }
        >
          <AnalyticsPage
            dataset={dataset}
            onSelectCityOnGlobe={(cid) => {
              setRoute("explore");
              window.setTimeout(() => handleSelectCity(cid, true), 60);
            }}
          />
        </Suspense>
      )}

      {/* Compact bottom-right camera controls (hidden during Snow Globe hero and Analytics) */}
      {!loading &&
        !error &&
        dataset &&
        !isSnowGlobeHero &&
        route !== "analytics" && (
          <div className="fixed bottom-20 right-4 z-20 hidden sm:flex flex-col gap-1.5 md:bottom-6 md:right-6">
            <button
              type="button"
              onClick={handleReturnToSnowGlobe}
              className="mm-icon-btn !h-9 !w-9"
              aria-label="View snow globe pedestal"
              title="Back to snow globe"
            >
              <Gift className="h-4 w-4 text-[var(--champagne-light)]" />
            </button>
            <button
              type="button"
              onClick={() => globeRef.current?.zoomBy(-0.42)}
              className="mm-icon-btn !h-9 !w-9"
              aria-label="Zoom in"
              title="Zoom in"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => globeRef.current?.zoomBy(0.42)}
              className="mm-icon-btn !h-9 !w-9"
              aria-label="Zoom out"
              title="Zoom out"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => globeRef.current?.resetView()}
              className="mm-icon-btn !h-9 !w-9"
              aria-label="Reset globe view"
              title="Reset globe view"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className="mm-icon-btn !h-9 !w-9"
              data-active={autoRotate}
              aria-label={
                autoRotate ? "Pause auto-rotation" : "Enable auto-rotation"
              }
              title={autoRotate ? "Pause rotation" : "Auto-rotate"}
            >
              {autoRotate ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}

      {/* Fullscreen zoomed-in regional Christmas scene */}
      {expandedSceneCity && (
        <FullscreenCityScene
          city={expandedSceneCity}
          scene={resolveCityScene(
            expandedSceneCity,
            currentByCity.get(expandedSceneCity.city_id) ?? null,
          )}
          current={currentByCity.get(expandedSceneCity.city_id) ?? null}
          histStat={histStatByCity.get(expandedSceneCity.city_id) ?? null}
          onPrevCity={() => handleStepSceneCity(-1)}
          onNextCity={() => handleStepSceneCity(1)}
          onCompare={(id) => {
            setExpandedSceneCityId(null);
            setCompareA(id);
            setCompareB(
              id === "fi_rovaniemi" ? "vn_ho_chi_minh_city" : "fi_rovaniemi",
            );
            handleNavigate("compare");
          }}
          onOpenHistory={() => {
            setExpandedSceneCityId(null);
            handleNavigate("time-machine");
          }}
          onClose={() => setExpandedSceneCityId(null)}
        />
      )}

      {/* Search modal */}
      {dataset && (
        <CitySearchModal
          open={searchOpen}
          cities={dataset.cities}
          currentWeather={dataset.currentWeather}
          selectedCityId={selectedCityId}
          onSelectCity={(cid) => {
            if (route === "analytics") setRoute("explore");
            handleSelectCity(cid, true);
          }}
          onClose={() => setSearchOpen(false)}
        />
      )}

      {/* Settings popover */}
      <SettingsPopover
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        quality={quality}
        onChangeQuality={setQuality}
        snowIntensity={snowIntensity}
        onChangeSnow={setSnowIntensity}
        regionalMetric={regionalMetric}
        onChangeRegionalMetric={setRegionalMetric}
        showSantaRoute={showSantaRoute}
        onToggleSantaRoute={() => setShowSantaRoute((v) => !v)}
        showShootingStars={showShootingStars}
        onToggleShootingStars={() => setShowShootingStars((v) => !v)}
        showCountryLabels={showCountryLabels}
        onToggleCountryLabels={() => setShowCountryLabels((v) => !v)}
        audioTrackId={audioTrackId}
        onChangeTrack={handleTrackChange}
        musicVolume={musicVolume}
        onChangeVolume={handleVolumeChange}
        reducedMotion={reducedMotion}
        onPreviewMagic={handlePreviewMagic}
        fps={fps}
      />
    </div>
  );
}
