import {
  Clock3,
  CloudSnow,
  Download,
  Droplets,
  GitCompareArrows,
  Wind,
  X,
} from "lucide-react";
import { resolveCityScene } from "../../config/cityScenes";
import { useClock } from "../../hooks/useClock";
import type {
  ChristmasForecast,
  City,
  CityHistoricalStat,
  CurrentWeather,
  HistoricalWeather,
} from "../../types";
import { calculateChristmasCountdown } from "../../utils/countdown";
import {
  formatHumidity,
  formatPercent,
  formatSignedTemp,
  formatSnowfall,
  formatTemp,
  formatUtcTimestamp,
  formatWind,
} from "../../utils/formatters";
import { downloadChristmasPostcard } from "../../utils/postcard";
import WeatherIcon from "../icons/WeatherIcon";
import { CitySceneWindow } from "./CityScenePortal";

interface CityDetailsPanelProps {
  city: City | null;
  current: CurrentWeather | null;
  histStat: CityHistoricalStat | null;
  forecast: ChristmasForecast | null;
  forecastStatus: string;
  selectedHistoricalYear?: number | null;
  historicalRow?: HistoricalWeather | null;
  onCompare: (cityId: string) => void;
  onOpenHistory: (cityId: string) => void;
  onExpandScene?: () => void;
  onClose: () => void;
}

function countryCodeToLabel(code: string): string {
  return (code || "").toUpperCase().slice(0, 2);
}

export default function CityDetailsPanel({
  city,
  current,
  histStat,
  forecast,
  forecastStatus,
  selectedHistoricalYear = null,
  historicalRow = null,
  onCompare,
  onOpenHistory,
  onExpandScene,
  onClose,
}: CityDetailsPanelProps) {
  const nowMs = useClock(1000);

  if (!city) return null;

  const scene = resolveCityScene(city, current);

  const countdown = calculateChristmasCountdown(city.timezone, nowMs);
  const forecastAnomaly =
    forecast?.temp_mean !== null &&
    forecast?.temp_mean !== undefined &&
    histStat?.mean_christmas_temp !== null &&
    histStat?.mean_christmas_temp !== undefined
      ? forecast.temp_mean - histStat.mean_christmas_temp
      : null;

  const displayTemp =
    selectedHistoricalYear !== null && historicalRow
      ? historicalRow.temp_mean
      : current?.temperature;
  const displayWeatherCode =
    selectedHistoricalYear !== null && historicalRow
      ? historicalRow.weather_code
      : current?.weather_code;
  const displayDesc =
    selectedHistoricalYear !== null
      ? (historicalRow?.weather_description ?? "No historical record")
      : (current?.weather_description ?? "Unavailable");

  return (
    <aside
      aria-label={`${city.city} weather details`}
      className="mm-glass mm-fade-up fixed z-20 flex flex-col overflow-hidden
                 inset-x-3 bottom-20 max-h-[56vh]
                 md:inset-x-auto md:bottom-auto md:right-[74px] md:top-20 md:w-[344px] md:max-h-[calc(100vh-112px)]"
    >
      {/* Drag indicator on mobile */}
      <div className="md:hidden flex justify-center pt-2">
        <span className="h-1 w-10 rounded-full bg-[rgba(255,241,214,0.2)]" />
      </div>

      <div className="overflow-y-auto mm-scroll p-5 space-y-4">
        {/* Header: Country indicator + City serif name + Close */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-[var(--champagne)]">
              <span className="rounded border border-[rgba(246,207,131,0.3)] px-1.5 py-0.5 tabular-nums">
                {countryCodeToLabel(city.country_code)}
              </span>
              <span className="truncate text-[var(--text-secondary)]">
                {city.country}
              </span>
            </div>
            <h2 className="font-display mt-1 text-3xl font-semibold leading-none tracking-tight text-[var(--warm-ivory)] truncate">
              {city.city}
            </h2>
            <p className="mt-1.5 text-[11px] tabular-nums text-[var(--text-secondary)]/85">
              {countdown.localDate} · {countdown.localTime} (
              {countdown.utcOffsetLabel})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close city panel"
            className="mm-icon-btn !h-8 !w-8 shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Climate-matched regional Christmas diorama preview (click to zoom fullscreen) */}
        {onExpandScene && (
          <CitySceneWindow
            scene={scene}
            cityName={city.city}
            onExpand={onExpandScene}
          />
        )}

        {/* Hero weather readout — inspired by dark obsidian weather cards */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[rgba(255,244,224,0.1)] bg-[rgba(255,244,224,0.05)] px-4 py-3.5">
          <div className="flex items-center gap-3">
            <WeatherIcon code={displayWeatherCode} size={50} />
            <div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-secondary)]">
                {selectedHistoricalYear !== null
                  ? `Dec 25, ${selectedHistoricalYear}`
                  : "Current"}
              </div>
              <div className="mt-0.5 text-xs font-medium text-[var(--warm-ivory)]">
                {displayDesc}
              </div>
              {selectedHistoricalYear === null && (
                <div className="text-[11px] tabular-nums text-[var(--text-secondary)]/80">
                  Feels {formatTemp(current?.apparent_temperature)}
                </div>
              )}
            </div>
          </div>
          <div className="tabular-nums text-4xl font-light tracking-tight text-[var(--champagne-light)]">
            {displayTemp !== null && displayTemp !== undefined
              ? `${Math.round(displayTemp)}°`
              : "N/A"}
          </div>
        </div>

        {/* Compact atmospheric metrics */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="mm-card-elevated px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
              <Droplets className="h-3 w-3 text-[#7DD3FC]" />
              {selectedHistoricalYear !== null ? "Min" : "Humidity"}
            </div>
            <div className="mt-0.5 tabular-nums font-semibold text-[var(--warm-ivory)]">
              {selectedHistoricalYear !== null
                ? formatTemp(historicalRow?.temp_min)
                : formatHumidity(current?.humidity)}
            </div>
          </div>
          <div className="mm-card-elevated px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
              <Wind className="h-3 w-3 text-[var(--champagne)]" />
              {selectedHistoricalYear !== null ? "Max" : "Wind"}
            </div>
            <div className="mt-0.5 tabular-nums font-semibold text-[var(--warm-ivory)]">
              {selectedHistoricalYear !== null
                ? formatTemp(historicalRow?.temp_max)
                : formatWind(current?.wind_speed)}
            </div>
          </div>
          <div className="mm-card-elevated px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
              <CloudSnow className="h-3 w-3 text-[var(--snow-white)]" />
              Snowfall
            </div>
            <div className="mt-0.5 tabular-nums font-semibold text-[var(--warm-ivory)]">
              {selectedHistoricalYear !== null
                ? formatSnowfall(historicalRow?.snowfall_sum, 1)
                : formatSnowfall(current?.snowfall, 1)}
            </div>
          </div>
        </div>

        {/* Christmas Countdown */}
        <div className="rounded-2xl border border-[rgba(246,213,142,0.28)] bg-[linear-gradient(135deg,rgba(228,109,133,0.2),rgba(78,161,146,0.16))] px-4 py-3">
          <div className="text-[10px] uppercase tracking-[0.2em] text-[var(--champagne)]">
            {countdown.isChristmasDay
              ? "Local Christmas Status"
              : `Christmas ${countdown.targetYear} Countdown`}
          </div>
          {countdown.isChristmasDay ? (
            <div className="font-display mt-1 text-2xl font-semibold text-[var(--champagne-light)]">
              Merry Christmas!
            </div>
          ) : (
            <div className="mt-1.5 grid grid-cols-4 gap-1 text-center tabular-nums">
              {[
                [countdown.days, "Days"],
                [countdown.hours, "Hrs"],
                [countdown.minutes, "Min"],
                [countdown.seconds, "Sec"],
              ].map(([val, lbl]) => (
                <div key={String(lbl)}>
                  <div className="text-lg font-semibold leading-none text-[var(--warm-ivory)]">
                    {String(val).padStart(2, "0")}
                  </div>
                  <div className="mt-0.5 text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                    {lbl}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Historical Dec 25 Baseline & Forecast */}
        <div className="space-y-2.5 border-t border-[rgba(255,241,214,0.08)] pt-3 text-xs">
          <div className="flex items-baseline justify-between">
            <span className="text-[var(--text-secondary)]">
              Hist. Dec 25 Mean (2016–2025)
            </span>
            <span className="tabular-nums font-semibold text-[var(--warm-ivory)]">
              {formatTemp(histStat?.mean_christmas_temp)}{" "}
              <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                (n={histStat?.temp_valid_years ?? 0})
              </span>
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-[var(--text-secondary)]">
              Dec 25 Snowfall Frequency
            </span>
            <span className="tabular-nums font-semibold text-[var(--snow-white)]">
              {formatPercent(histStat?.snowfall_frequency, 0)}{" "}
              <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                ({histStat?.snow_days ?? 0}/{histStat?.valid_snow_years ?? 0})
              </span>
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-[var(--text-secondary)]">
              Forecast ({forecast?.forecast_date ?? forecastStatus})
            </span>
            {forecast ? (
              <span className="tabular-nums font-semibold text-[var(--champagne-light)]">
                {formatTemp(forecast.temp_mean)}{" "}
                {forecastAnomaly !== null && (
                  <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                    ({formatSignedTemp(forecastAnomaly)})
                  </span>
                )}
              </span>
            ) : (
              <span className="text-[11px] text-[var(--text-secondary)]">
                Unavailable
              </span>
            )}
          </div>
          <p className="text-[10px] leading-snug text-[var(--text-subtle)]">
            Snowfall frequency measures Dec 25 days with snowfall &gt; 0 cm —
            not forecast probability or ground snow cover.
          </p>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onCompare(city.city_id)}
            className="mm-btn text-xs"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            Compare
          </button>
          <button
            type="button"
            onClick={() => onOpenHistory(city.city_id)}
            className="mm-btn text-xs"
          >
            <Clock3 className="h-3.5 w-3.5" />
            History
          </button>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadChristmasPostcard({ city, current, histStat, countdown })
          }
          className="mm-btn mm-btn-gold w-full text-xs"
        >
          <Download className="h-3.5 w-3.5" />
          Download Christmas Postcard
        </button>

        <div className="text-[10px] text-center tabular-nums text-[var(--text-subtle)]">
          Updated {formatUtcTimestamp(current?.observed_at)} · {city.source}
        </div>
      </div>
    </aside>
  );
}
