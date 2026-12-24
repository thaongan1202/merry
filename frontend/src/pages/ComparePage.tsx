import { ArrowLeftRight, X } from "lucide-react";
import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import WeatherIcon from "../components/icons/WeatherIcon";
import { useClock } from "../hooks/useClock";
import type { MerryMetricsDataset } from "../types";
import {
  calculateChristmasCountdown,
  getLocalTimeDifferenceHours,
} from "../utils/countdown";
import {
  formatHourDiff,
  formatPercent,
  formatSignedTemp,
  formatSnowfall,
  formatTemp,
} from "../utils/formatters";

interface ComparePageProps {
  dataset: MerryMetricsDataset;
  cityAId: string;
  cityBId: string;
  onChangeCityA: (cityId: string) => void;
  onChangeCityB: (cityId: string) => void;
  onClose: () => void;
}

export default function ComparePage({
  dataset,
  cityAId,
  cityBId,
  onChangeCityA,
  onChangeCityB,
  onClose,
}: ComparePageProps) {
  const nowMs = useClock(1000);
  const years = dataset.metadata.historical_year_range?.years ?? [];

  const cityA =
    dataset.cities.find((c) => c.city_id === cityAId) ?? dataset.cities[0];
  const cityB =
    dataset.cities.find((c) => c.city_id === cityBId) ??
    dataset.cities[1] ??
    dataset.cities[0];

  const curA = dataset.currentWeather.find((w) => w.city_id === cityA.city_id);
  const curB = dataset.currentWeather.find((w) => w.city_id === cityB.city_id);
  const statA = dataset.analytics.city_historical_stats.find(
    (s) => s.city_id === cityA.city_id,
  );
  const statB = dataset.analytics.city_historical_stats.find(
    (s) => s.city_id === cityB.city_id,
  );

  const cdA = calculateChristmasCountdown(cityA.timezone, nowMs);
  const cdB = calculateChristmasCountdown(cityB.timezone, nowMs);
  const offsetDiff = getLocalTimeDifferenceHours(
    cityA.timezone,
    cityB.timezone,
    nowMs,
  );

  const series = useMemo(
    () =>
      years.map((yr) => {
        const a = dataset.historicalWeather.find(
          (h) => h.city_id === cityA.city_id && h.year === yr,
        );
        const b = dataset.historicalWeather.find(
          (h) => h.city_id === cityB.city_id && h.year === yr,
        );
        return {
          year: String(yr),
          [cityA.city]: a?.temp_mean ?? null,
          [cityB.city]: b?.temp_mean ?? null,
        };
      }),
    [cityA, cityB, dataset.historicalWeather, years],
  );

  const handleSwap = () => {
    onChangeCityA(cityB.city_id);
    onChangeCityB(cityA.city_id);
  };

  return (
    <section
      aria-label="Compare two cities"
      className="mm-glass mm-fade-up fixed z-20 flex flex-col overflow-hidden
                 inset-x-3 bottom-20 max-h-[62vh]
                 md:inset-x-auto md:bottom-6 md:left-6 md:right-6 md:max-h-[46vh] md:mx-auto md:max-w-5xl"
    >
      <div className="overflow-y-auto mm-scroll p-4 sm:p-5 space-y-4">
        {/* Top selector row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[260px]">
            <select
              value={cityA.city_id}
              onChange={(e) => onChangeCityA(e.target.value)}
              aria-label="Select first city"
              className="mm-select !text-xs flex-1"
            >
              {dataset.cities.map((c) => (
                <option key={c.city_id} value={c.city_id}>
                  {c.city} ({c.country})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSwap}
              className="mm-icon-btn !h-8 !w-8 shrink-0"
              aria-label="Swap cities"
              title="Swap cities"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>
            <select
              value={cityB.city_id}
              onChange={(e) => onChangeCityB(e.target.value)}
              aria-label="Select second city"
              className="mm-select !text-xs flex-1"
            >
              {dataset.cities.map((c) => (
                <option key={c.city_id} value={c.city_id}>
                  {c.city} ({c.country})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mm-icon-btn !h-8 !w-8 shrink-0"
            aria-label="Close comparison"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Comparison columns */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.15fr]">
          {/* Dual city summary */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  city: cityA,
                  cur: curA,
                  stat: statA,
                  cd: cdA,
                  accent: "text-[var(--champagne-light)]",
                },
                {
                  city: cityB,
                  cur: curB,
                  stat: statB,
                  cd: cdB,
                  accent: "text-[#FF6B8A]",
                },
              ].map(({ city, cur, stat, cd, accent }) => (
                <div
                  key={city.city_id}
                  className="mm-card-elevated p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <div className="font-display text-lg font-semibold leading-tight text-[var(--warm-ivory)] truncate">
                        {city.city}
                      </div>
                      <div className="text-[10px] text-[var(--text-secondary)] truncate">
                        {city.country}
                      </div>
                    </div>
                    <WeatherIcon code={cur?.weather_code} size={28} />
                  </div>
                  <div className={`tabular-nums text-2xl font-light ${accent}`}>
                    {formatTemp(cur?.temperature)}
                  </div>
                  <div className="space-y-1 text-[11px] tabular-nums text-[var(--text-secondary)]">
                    <div className="flex justify-between">
                      <span>Local</span>
                      <span className="text-[var(--warm-ivory)]">
                        {cd.localTime.slice(0, 5)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Hist. mean</span>
                      <span className="text-[var(--warm-ivory)]">
                        {formatTemp(stat?.mean_christmas_temp)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Snow freq.</span>
                      <span className="text-[var(--snow-white)]">
                        {formatPercent(stat?.snowfall_frequency, 0)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Snow now</span>
                      <span>{formatSnowfall(cur?.snowfall, 1)}</span>
                    </div>
                    <div className="pt-1 border-t border-[rgba(255,241,214,0.06)] text-[10px] text-[var(--champagne)]">
                      {cd.isChristmasDay
                        ? "Merry Christmas!"
                        : `${cd.days}d ${cd.hours}h ${cd.minutes}m`}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Difference strip */}
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[rgba(246,213,142,0.22)] bg-[linear-gradient(135deg,rgba(228,109,133,0.18),rgba(78,161,146,0.14))] px-3 py-2 text-center text-[11px]">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Temp Δ (A−B)
                </div>
                <div className="tabular-nums font-semibold text-[var(--warm-ivory)]">
                  {curA?.temperature != null && curB?.temperature != null
                    ? formatSignedTemp(curA.temperature - curB.temperature)
                    : "N/A"}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Clock Δ
                </div>
                <div className="tabular-nums font-semibold text-[var(--warm-ivory)]">
                  {formatHourDiff(offsetDiff)}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
                  Hist. Δ
                </div>
                <div className="tabular-nums font-semibold text-[var(--warm-ivory)]">
                  {statA?.mean_christmas_temp != null &&
                  statB?.mean_christmas_temp != null
                    ? formatSignedTemp(
                        statA.mean_christmas_temp - statB.mean_christmas_temp,
                      )
                    : "N/A"}
                </div>
              </div>
            </div>
          </div>

          {/* Historical comparison line chart */}
          <div className="mm-card-elevated p-3 flex flex-col">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--warm-ivory)]">
                Dec 25 Mean Temperature Comparison (2016–2025)
              </span>
              <span className="text-[10px] text-[var(--text-secondary)]">
                Great-circle arc shown on globe
              </span>
            </div>
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid
                    stroke="rgba(255,241,214,0.06)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="year"
                    stroke="rgba(184,177,191,0.55)"
                    tickLine={false}
                    axisLine={false}
                    fontSize={10}
                  />
                  <YAxis
                    stroke="rgba(184,177,191,0.55)"
                    tickLine={false}
                    axisLine={false}
                    fontSize={10}
                    unit="°"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(28,24,48,0.94)",
                      border: "1px solid rgba(246,213,142,0.32)",
                      borderRadius: 12,
                      fontSize: 11,
                      color: "#FFF8EE",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line
                    type="monotone"
                    dataKey={cityA.city}
                    stroke="#F6D58E"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#FFE8B8" }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey={cityB.city}
                    stroke="#F394A7"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "#F394A7" }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
