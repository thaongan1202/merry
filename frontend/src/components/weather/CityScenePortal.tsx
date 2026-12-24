import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  CloudSnow,
  Download,
  Droplets,
  GitCompareArrows,
  Maximize2,
  Minimize2,
  Wind,
  X,
} from "lucide-react";
import { useEffect, useMemo } from "react";
import type { CitySceneMeta } from "../../config/cityScenes";
import { useClock } from "../../hooks/useClock";
import type { City, CityHistoricalStat, CurrentWeather } from "../../types";
import { calculateChristmasCountdown } from "../../utils/countdown";
import {
  formatHumidity,
  formatPercent,
  formatSnowfall,
  formatTemp,
  formatWind,
} from "../../utils/formatters";
import { downloadChristmasPostcard } from "../../utils/postcard";
import WeatherIcon from "../icons/WeatherIcon";

interface WeatherParticlesProps {
  atmosphere: CitySceneMeta["atmosphere"];
  hasAurora?: boolean;
  dense?: boolean;
}

/** Deterministic lightweight CSS weather/aurora layer synced to real data. */
function SceneAtmosphereLayer({
  atmosphere,
  hasAurora = false,
  dense = false,
}: WeatherParticlesProps) {
  const items = useMemo(() => {
    const count = dense ? 34 : 18;
    return Array.from({ length: count }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((seed * 7 + 13) % 233280) / 233280;
      const r3 = ((seed * 19 + 71) % 233280) / 233280;
      return {
        id: i,
        left: `${(r1 * 100).toFixed(1)}%`,
        top: `${(r2 * 100).toFixed(1)}%`,
        size: 2 + r3 * (atmosphere === "bokeh" ? 9 : 4),
        delay: `${(-r2 * 6).toFixed(2)}s`,
        duration: `${(
          (atmosphere === "rain" ? 0.9 : atmosphere === "snow" ? 4.2 : 5.6) +
          r3 * 2.8
        ).toFixed(2)}s`,
        opacity: 0.35 + r1 * 0.55,
      };
    });
  }, [atmosphere, dense]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Delicate animated Northern Lights ribbon for Arctic / Nordic cities */}
      {hasAurora && (
        <div
          className="mm-aurora-ribbon absolute -top-2 inset-x-0 h-[48%] opacity-85 mix-blend-screen"
          style={{
            background:
              "radial-gradient(ellipse 68% 46% at 36% 28%, rgba(110, 231, 183, 0.62), transparent 72%), radial-gradient(ellipse 58% 42% at 68% 24%, rgba(147, 197, 253, 0.54), transparent 70%), radial-gradient(ellipse 42% 32% at 50% 42%, rgba(243, 148, 167, 0.28), transparent 70%)",
          }}
        />
      )}

      {/* Subtle glass snow-globe sheen */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 55% at 22% 8%, rgba(255, 248, 235, 0.16), transparent 55%), linear-gradient(180deg, rgba(16, 18, 42, 0.08) 0%, rgba(16, 14, 34, 0.1) 58%, rgba(18, 14, 34, 0.62) 100%)",
        }}
      />

      {atmosphere === "snow" &&
        items.map((p) => (
          <span
            key={p.id}
            className="mm-scene-snow absolute rounded-full bg-[#F4F8FF]"
            style={{
              left: p.left,
              top: "-10px",
              width: `${p.size}px`,
              height: `${p.size}px`,
              opacity: p.opacity,
              animationDelay: p.delay,
              animationDuration: p.duration,
              boxShadow: "0 0 6px rgba(244, 248, 255, 0.65)",
            }}
          />
        ))}

      {atmosphere === "rain" &&
        items.map((p) => (
          <span
            key={p.id}
            className="mm-scene-rain absolute w-[1.2px] rounded-full bg-[#BFD9FF]"
            style={{
              left: p.left,
              top: "-24px",
              height: `${12 + p.size * 2.5}px`,
              opacity: p.opacity * 0.72,
              animationDelay: p.delay,
              animationDuration: p.duration,
            }}
          />
        ))}

      {(atmosphere === "bokeh" || atmosphere === "stars") &&
        items.map((p) => (
          <span
            key={p.id}
            className="mm-scene-twinkle absolute rounded-full"
            style={{
              left: p.left,
              top: p.top,
              width: `${atmosphere === "bokeh" ? p.size : Math.max(1.8, p.size * 0.6)}px`,
              height: `${atmosphere === "bokeh" ? p.size : Math.max(1.8, p.size * 0.6)}px`,
              background:
                atmosphere === "bokeh"
                  ? "rgba(255, 228, 168, 0.55)"
                  : "rgba(255, 248, 232, 0.85)",
              opacity: p.opacity * (atmosphere === "bokeh" ? 0.55 : 0.7),
              animationDelay: p.delay,
              animationDuration: p.duration,
              boxShadow:
                atmosphere === "bokeh"
                  ? "0 0 12px rgba(246, 213, 142, 0.5)"
                  : "0 0 5px rgba(255, 248, 232, 0.6)",
            }}
          />
        ))}
    </div>
  );
}

interface CitySceneWindowProps {
  scene: CitySceneMeta;
  cityName: string;
  onExpand: () => void;
}

/**
 * Compact arched snow-globe diorama preview window embedded in CityDetailsPanel.
 * Clicking zooms straight into the fullscreen interactive scene portal.
 */
export function CitySceneWindow({
  scene,
  cityName,
  onExpand,
}: CitySceneWindowProps) {
  return (
    <button
      type="button"
      onClick={onExpand}
      aria-label={`Enter Christmas scene for ${cityName}`}
      className="group relative block w-full overflow-hidden rounded-2xl border border-[rgba(255,244,224,0.22)] text-left cursor-pointer shadow-[0_10px_28px_rgba(8,6,20,0.45)] focus-visible:outline focus-visible:outline-[var(--champagne)]"
      style={{ aspectRatio: "16 / 9" }}
    >
      <img
        src={scene.imageUrl}
        alt={`${scene.label} festive miniature diorama`}
        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 mm-scene-kenburns"
        style={{ objectPosition: scene.imagePosition ?? "50% 50%" }}
        loading="eager"
      />
      <SceneAtmosphereLayer
        atmosphere={scene.atmosphere}
        hasAurora={scene.hasAurora}
      />

      {/* Subtle glass dome edge highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-[rgba(255,248,235,0.24)]"
      />

      {/* Bottom scene label + Zoom button */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-3 pb-2.5 pt-6">
        <div className="min-w-0">
          <div className="truncate text-[11px] font-semibold text-[var(--warm-ivory)] drop-shadow-[0_1px_4px_rgba(8,6,20,0.95)]">
            {scene.label}
          </div>
          <div className="truncate text-[9px] text-[var(--text-secondary)]/95 drop-shadow-[0_1px_4px_rgba(8,6,20,0.95)]">
            {scene.atmosphere === "snow"
              ? "Live snowfall"
              : scene.atmosphere === "rain"
                ? "Live rain"
                : scene.isIllustrativeSnow
                  ? "Illustrative snow · Calm now"
                  : "Festive twilight scene"}
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[rgba(255,232,184,0.42)] bg-[rgba(24,20,44,0.72)] px-2.5 py-1 text-[10px] font-medium text-[var(--champagne-light)] backdrop-blur-md transition-colors group-hover:bg-[rgba(228,109,133,0.48)]">
          <Maximize2 className="h-3 w-3" />
          Zoom scene
        </span>
      </div>
    </button>
  );
}

interface FullscreenCitySceneProps {
  city: City;
  scene: CitySceneMeta;
  current: CurrentWeather | null;
  histStat: CityHistoricalStat | null;
  onPrevCity: () => void;
  onNextCity: () => void;
  onCompare: (cityId: string) => void;
  onOpenHistory: () => void;
  onClose: () => void;
}

/**
 * Fullscreen zoomed-in Christmas diorama experience for the selected city.
 * Combines the regional miniature illustration with real Open-Meteo telemetry,
 * honest attribution, live local countdown, and quick city-to-city hopping.
 */
export function FullscreenCityScene({
  city,
  scene,
  current,
  histStat,
  onPrevCity,
  onNextCity,
  onCompare,
  onOpenHistory,
  onClose,
}: FullscreenCitySceneProps) {
  const nowMs = useClock(1000);
  const countdown = calculateChristmasCountdown(city.timezone, nowMs);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onPrevCity();
      if (e.key === "ArrowRight") onNextCity();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrevCity, onNextCity]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${city.city} Christmas scene`}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(14,14,32,0.82)] p-3 backdrop-blur-md sm:p-6 mm-scene-zoom-in"
    >
      <div className="relative flex h-full max-h-[820px] w-full max-w-6xl flex-col overflow-hidden rounded-[28px] border border-[rgba(255,244,224,0.24)] shadow-[0_32px_90px_rgba(6,4,18,0.82)]">
        {/* Full-bleed illustrated Christmas diorama */}
        <img
          src={scene.imageUrl}
          alt={`${scene.label} Christmas diorama for ${city.city}`}
          className="absolute inset-0 h-full w-full object-cover mm-scene-kenburns"
          style={{ objectPosition: scene.imagePosition ?? "50% 50%" }}
        />
        <SceneAtmosphereLayer
          atmosphere={scene.atmosphere}
          hasAurora={scene.hasAurora}
          dense
        />

        {/* Delicate snow-globe inner glass frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[28px] ring-1 ring-inset ring-[rgba(255,248,235,0.28)]"
        />

        {/* Top bar */}
        <div className="relative z-10 flex items-start justify-between gap-3 p-4 sm:p-6">
          <div className="rounded-2xl border border-[rgba(255,244,224,0.18)] bg-[rgba(20,17,38,0.68)] px-4 py-2.5 backdrop-blur-xl">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-[var(--champagne)]">
              <span className="rounded border border-[rgba(246,213,142,0.38)] px-1.5 py-0.5 tabular-nums">
                {(city.country_code || "").toUpperCase().slice(0, 2)}
              </span>
              <span className="text-[var(--text-secondary)]">
                {city.country}
              </span>
            </div>
            <h2 className="font-display mt-0.5 text-3xl font-semibold leading-none text-[var(--warm-ivory)] sm:text-5xl">
              {city.city}
            </h2>
            <p className="mt-1 text-[11px] tabular-nums text-[var(--text-secondary)]">
              {countdown.localDate} · {countdown.localTime} (
              {countdown.utcOffsetLabel})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrevCity}
              aria-label="Previous city scene"
              className="mm-icon-btn !h-10 !w-10"
              title="Previous city (←)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNextCity}
              aria-label="Next city scene"
              className="mm-icon-btn !h-10 !w-10"
              title="Next city (→)"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to 3D globe"
              className="mm-btn !px-3.5 !py-2 text-xs bg-[rgba(20,17,38,0.78)] backdrop-blur-xl"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to globe</span>
              <X className="h-3.5 w-3.5 sm:hidden" />
            </button>
          </div>
        </div>

        {/* Bottom glass HUD strip with live data & countdown */}
        <div className="relative z-10 mt-auto p-4 sm:p-6">
          <div className="mm-glass flex flex-col gap-4 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
            {/* Live weather */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-3">
                <WeatherIcon code={current?.weather_code} size={52} />
                <div>
                  <div className="tabular-nums text-4xl font-light leading-none text-[var(--champagne-light)]">
                    {formatTemp(current?.temperature)}
                  </div>
                  <div className="mt-1 text-xs font-medium text-[var(--warm-ivory)]">
                    {current?.weather_description ?? "Unavailable"}
                  </div>
                </div>
              </div>

              <div className="hidden h-10 w-px bg-[rgba(255,244,224,0.14)] md:block" />

              <div className="grid grid-cols-3 gap-3 text-[11px]">
                <div>
                  <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                    <Droplets className="h-3 w-3 text-[#7DD3FC]" />
                    Humidity
                  </div>
                  <div className="mt-0.5 tabular-nums font-semibold text-[var(--warm-ivory)]">
                    {formatHumidity(current?.humidity)}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                    <Wind className="h-3 w-3 text-[var(--champagne)]" />
                    Wind
                  </div>
                  <div className="mt-0.5 tabular-nums font-semibold text-[var(--warm-ivory)]">
                    {formatWind(current?.wind_speed)}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-[var(--text-secondary)]">
                    <CloudSnow className="h-3 w-3 text-[var(--snow-white)]" />
                    Snowfall
                  </div>
                  <div className="mt-0.5 tabular-nums font-semibold text-[var(--warm-ivory)]">
                    {formatSnowfall(current?.snowfall, 1)}
                  </div>
                </div>
              </div>
            </div>

            {/* Countdown + historical summary */}
            <div className="flex flex-col gap-2 sm:items-end">
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[9px] uppercase tracking-[0.2em] text-[var(--champagne)]">
                    {countdown.isChristmasDay
                      ? "Celebrating Locally"
                      : `Christmas ${countdown.targetYear}`}
                  </div>
                  {countdown.isChristmasDay ? (
                    <div className="font-display text-2xl text-[var(--champagne-light)]">
                      Merry Christmas!
                    </div>
                  ) : (
                    <div className="tabular-nums text-lg font-semibold text-[var(--warm-ivory)]">
                      {String(countdown.days).padStart(2, "0")}d{" "}
                      {String(countdown.hours).padStart(2, "0")}h{" "}
                      {String(countdown.minutes).padStart(2, "0")}m{" "}
                      {String(countdown.seconds).padStart(2, "0")}s
                    </div>
                  )}
                </div>
                <div className="h-8 w-px bg-[rgba(255,244,224,0.14)]" />
                <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                  <div>
                    Dec 25 Avg:{" "}
                    <span className="font-semibold text-[var(--warm-ivory)]">
                      {formatTemp(histStat?.mean_christmas_temp)}
                    </span>
                  </div>
                  <div>
                    Snow freq:{" "}
                    <span className="font-semibold text-[var(--snow-white)]">
                      {formatPercent(histStat?.snowfall_frequency, 0)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCompare(city.city_id)}
                  className="mm-btn text-xs !py-1.5"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  Compare
                </button>
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="mm-btn text-xs !py-1.5"
                >
                  <Clock3 className="h-3.5 w-3.5" />
                  History
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadChristmasPostcard({
                      city,
                      current,
                      histStat,
                      countdown,
                    })
                  }
                  className="mm-btn mm-btn-gold text-xs !py-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  Postcard
                </button>
              </div>
            </div>
          </div>

          <p className="mt-2 text-center text-[10px] text-[var(--text-secondary)]/85 drop-shadow-[0_1px_4px_rgba(6,4,18,0.95)]">
            {scene.label} — {scene.caption}. Illustrative regional Christmas
            scene; weather metrics are real Open-Meteo observations.
          </p>
        </div>
      </div>
    </div>
  );
}
