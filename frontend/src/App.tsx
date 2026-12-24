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

  // Opening interactive 3D Snow Globe hero state (click globe to zoom inside!)
  const [isSnowGlobeHero, setIsSnowGlobeHero] = useState(true);
  const [expandedSceneCityId, setExpandedSceneCityId] = useState<string | null>(
    null,
  );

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
  }, []);

  const handleReturnToSnowGlobe = useCallback(() => {
    setExpandedSceneCityId(null);
    setSelectedCityId(null);
    setSettingsOpen(false);
    setRoute("explore");
    setIsSnowGlobeHero(true);
  }, []);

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

      {/* Interactive 3D Snow Globe Hero overlay (click the glass globe to step inside!) */}
      {!loading && !error && dataset && isSnowGlobeHero && (
        <div
          role="region"
          aria-label="MerryMetrics interactive snow globe entrance"
          className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between py-6 px-4 sm:py-8"
        >
          <div className="text-center mm-fade-up">
            <h1 className="font-display text-4xl font-semibold tracking-[0.04em] text-[var(--warm-ivory)] drop-shadow-[0_2px_18px_rgba(12,10,28,0.8)] sm:text-6xl">
              MerryMetrics
            </h1>
            <p className="mt-1.5 text-[11px] uppercase tracking-[0.28em] text-[var(--champagne-light)]/90 sm:text-xs">
              Explore Christmas Through Data
            </p>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-2.5 mm-fade-up">
            <button
              type="button"
              onClick={handleEnterSnowGlobe}
              className="mm-btn mm-btn-gold !px-6 !py-2.5 text-sm shadow-[0_12px_34px_rgba(10,8,24,0.55)] backdrop-blur-xl"
            >
              <Sparkles className="h-4 w-4 text-[var(--champagne-light)]" />
              Click snow globe to explore
            </button>
            <span className="text-[10px] tracking-wide text-[var(--text-secondary)]/85 drop-shadow-[0_1px_6px_rgba(12,10,28,0.9)]">
              245 cities · Tap the glass globe or press to zoom in
            </span>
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
