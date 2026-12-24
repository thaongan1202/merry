import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MerryMetricsDataset } from "../types";
import {
  formatPercent,
  formatSignedTemp,
  formatTemp,
  formatUtcTimestamp,
} from "../utils/formatters";

interface AnalyticsPageProps {
  dataset: MerryMetricsDataset;
  onSelectCityOnGlobe: (cityId: string) => void;
}

const TOOLTIP_STYLE = {
  backgroundColor: "rgba(28, 24, 48, 0.94)",
  border: "1px solid rgba(246, 213, 142, 0.3)",
  borderRadius: 12,
  fontSize: 12,
  color: "#FFF8EE",
  boxShadow: "0 12px 32px rgba(10, 8, 22, 0.5)",
};

export default function AnalyticsPage({
  dataset,
  onSelectCityOnGlobe,
}: AnalyticsPageProps) {
  const years = dataset.metadata.historical_year_range?.years ?? [];
  const [continentFilter, setContinentFilter] = useState("ALL");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [yearFilter, setYearFilter] = useState<number>(
    years[years.length - 1] ?? 2025,
  );
  const [activeTab, setActiveTab] = useState<
    "overview" | "history" | "vietnam"
  >("overview");

  const continents = useMemo(
    () =>
      Array.from(
        new Set(dataset.cities.map((c) => c.continent ?? "Unknown")),
      ).sort(),
    [dataset.cities],
  );

  const countries = useMemo(() => {
    const base =
      continentFilter === "ALL"
        ? dataset.cities
        : dataset.cities.filter(
            (c) => (c.continent ?? "Unknown") === continentFilter,
          );
    return Array.from(new Set(base.map((c) => c.country))).sort();
  }, [dataset.cities, continentFilter]);

  const filteredCities = useMemo(
    () =>
      dataset.cities.filter((c) => {
        if (
          continentFilter !== "ALL" &&
          (c.continent ?? "Unknown") !== continentFilter
        )
          return false;
        if (countryFilter !== "ALL" && c.country !== countryFilter)
          return false;
        return true;
      }),
    [dataset.cities, continentFilter, countryFilter],
  );

  const filteredIds = useMemo(
    () => new Set(filteredCities.map((c) => c.city_id)),
    [filteredCities],
  );

  const currentByCity = useMemo(
    () => new Map(dataset.currentWeather.map((w) => [w.city_id, w])),
    [dataset.currentWeather],
  );

  const kpis = useMemo(() => {
    const cur = filteredCities
      .map((c) => ({ city: c, w: currentByCity.get(c.city_id) }))
      .filter((x) => x.w && x.w.temperature !== null);
    const avg =
      cur.length > 0
        ? cur.reduce((s, x) => s + (x.w!.temperature ?? 0), 0) / cur.length
        : null;
    const sorted = [...cur].sort(
      (a, b) => (a.w!.temperature ?? 0) - (b.w!.temperature ?? 0),
    );
    const snowing = cur.filter(
      (x) => x.w?.snowfall !== null && (x.w?.snowfall ?? 0) > 0,
    ).length;
    return {
      total: filteredCities.length,
      avg,
      coldest: sorted[0] ?? null,
      warmest: sorted[sorted.length - 1] ?? null,
      snowing,
    };
  }, [filteredCities, currentByCity]);

  const coldestChart = useMemo(
    () =>
      filteredCities
        .map((c) => ({
          city: c.city,
          temperature: currentByCity.get(c.city_id)?.temperature ?? null,
        }))
        .filter(
          (r): r is { city: string; temperature: number } =>
            r.temperature !== null,
        )
        .sort((a, b) => a.temperature - b.temperature)
        .slice(0, 10),
    [filteredCities, currentByCity],
  );

  const warmestChart = useMemo(
    () =>
      filteredCities
        .map((c) => ({
          city: c.city,
          temperature: currentByCity.get(c.city_id)?.temperature ?? null,
        }))
        .filter(
          (r): r is { city: string; temperature: number } =>
            r.temperature !== null,
        )
        .sort((a, b) => b.temperature - a.temperature)
        .slice(0, 10),
    [filteredCities, currentByCity],
  );

  const trendChart = useMemo(() => {
    const byYear = new Map<number, number[]>();
    for (const r of dataset.historicalWeather) {
      if (!filteredIds.has(r.city_id) || r.temp_mean === null) continue;
      const list = byYear.get(r.year) ?? [];
      list.push(r.temp_mean);
      byYear.set(r.year, list);
    }
    return years.map((yr) => {
      const vals = byYear.get(yr) ?? [];
      return {
        year: String(yr),
        avgMean:
          vals.length > 0
            ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2))
            : null,
      };
    });
  }, [dataset.historicalWeather, filteredIds, years]);

  const snowfallFreqChart = useMemo(
    () =>
      dataset.analytics.city_historical_stats
        .filter((s) => filteredIds.has(s.city_id))
        .filter((s) => s.snowfall_frequency !== null && s.snow_days > 0)
        .sort(
          (a, b) => (b.snowfall_frequency ?? 0) - (a.snowfall_frequency ?? 0),
        )
        .slice(0, 10)
        .map((s) => ({
          city: s.city,
          frequencyPct: Number(((s.snowfall_frequency ?? 0) * 100).toFixed(1)),
        })),
    [dataset.analytics.city_historical_stats, filteredIds],
  );

  const yearSnapshotChart = useMemo(
    () =>
      filteredCities
        .map((c) => {
          const h = dataset.historicalWeather.find(
            (r) => r.city_id === c.city_id && r.year === yearFilter,
          );
          return { city: c.city, temp_mean: h?.temp_mean ?? null };
        })
        .filter(
          (r): r is { city: string; temp_mean: number } => r.temp_mean !== null,
        )
        .sort((a, b) => a.temp_mean - b.temp_mean)
        .slice(0, 10),
    [filteredCities, dataset.historicalWeather, yearFilter],
  );

  const forecastChart = useMemo(
    () =>
      dataset.analytics.forecast_vs_baseline
        .filter((r) => filteredIds.has(r.city_id) && r.anomaly_celsius !== null)
        .slice(0, 14),
    [dataset.analytics.forecast_vs_baseline, filteredIds],
  );

  return (
    <div className="fixed inset-0 z-20 overflow-y-auto mm-scroll bg-[rgba(22,20,42,0.78)] backdrop-blur-md pt-20 pb-24 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Heading + restrained filters */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.26em] text-[var(--champagne)]">
              Analytical Observatory · DuckDB SQL
            </p>
            <h1 className="font-display mt-1 text-4xl font-medium tracking-tight text-[var(--warm-ivory)]">
              Global Christmas Climate
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Tracked-city averages only · Snapshot{" "}
              {formatUtcTimestamp(
                dataset.metadata.data_freshness.latest_observed_at,
              )}{" "}
              · Historical coverage{" "}
              {dataset.metadata.coverage.historical_coverage_pct}% (
              {dataset.metadata.coverage.historical_actual_rows}/
              {dataset.metadata.coverage.historical_expected_rows})
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center">
            <select
              value={continentFilter}
              onChange={(e) => {
                setContinentFilter(e.target.value);
                setCountryFilter("ALL");
              }}
              aria-label="Filter by continent"
              className="mm-select !text-xs sm:!w-40"
            >
              <option value="ALL">All continents</option>
              {continents.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              aria-label="Filter by country"
              className="mm-select !text-xs sm:!w-40"
            >
              <option value="ALL">All countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(Number(e.target.value))}
              aria-label="Filter historical year"
              className="mm-select !text-xs sm:!w-32"
            >
              {years.map((yr) => (
                <option key={yr} value={yr}>
                  Dec 25, {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Minimal KPI strip */}
        <div className="mm-card grid grid-cols-2 divide-y divide-[rgba(255,241,214,0.06)] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0 lg:divide-x">
          {[
            { label: "Tracked cities", value: String(kpis.total) },
            { label: "Avg current temp", value: formatTemp(kpis.avg) },
            {
              label: "Coldest city",
              value: formatTemp(kpis.coldest?.w?.temperature),
              sub: kpis.coldest?.city.city,
            },
            {
              label: "Warmest city",
              value: formatTemp(kpis.warmest?.w?.temperature),
              sub: kpis.warmest?.city.city,
            },
            { label: "Snowing now", value: String(kpis.snowing) },
            {
              label: "Historical coverage",
              value: `${dataset.metadata.coverage.historical_coverage_pct}%`,
            },
          ].map((item) => (
            <div key={item.label} className="px-4 py-3.5">
              <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                {item.label}
              </div>
              <div className="tabular-nums mt-1 text-xl font-light text-[var(--warm-ivory)]">
                {item.value}
              </div>
              {item.sub && (
                <div className="text-[10px] text-[var(--champagne)]/80 truncate">
                  {item.sub}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Progressive disclosure section tabs */}
        <div className="flex items-center gap-1 border-b border-[rgba(255,241,214,0.08)] pb-2 text-xs">
          {(
            [
              ["overview", "Current & Extremes"],
              ["history", "Historical & Forecast"],
              ["vietnam", "Vietnam vs World"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-full px-4 py-1.5 font-medium transition-colors cursor-pointer ${
                activeTab === id
                  ? "bg-[rgba(228,109,133,0.28)] text-[var(--champagne-light)] border border-[rgba(246,213,142,0.36)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--warm-ivory)] border border-transparent"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="mm-card p-5">
              <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
                Coldest Tracked Cities
              </h2>
              <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
                Current temperature (°C) — Open-Meteo
              </p>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={coldestChart}
                    layout="vertical"
                    margin={{ left: 22, right: 16 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,241,214,0.05)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      stroke="rgba(184,177,191,0.55)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      unit="°"
                    />
                    <YAxis
                      type="category"
                      dataKey="city"
                      width={132}
                      tick={{ width: 132 }}
                      stroke="rgba(184,177,191,0.75)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="temperature"
                      name="Temp (°C)"
                      fill="#7DD3FC"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mm-card p-5">
              <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
                Warmest Tracked Cities
              </h2>
              <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
                Current temperature (°C) — Open-Meteo
              </p>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={warmestChart}
                    layout="vertical"
                    margin={{ left: 22, right: 16 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,241,214,0.05)"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      stroke="rgba(184,177,191,0.55)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      unit="°"
                    />
                    <YAxis
                      type="category"
                      dataKey="city"
                      width={132}
                      tick={{ width: 132 }}
                      stroke="rgba(184,177,191,0.75)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="temperature"
                      name="Temp (°C)"
                      fill="#F6CF83"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mm-card p-5 lg:col-span-2">
              <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
                Christmas Weather by Continent
              </h2>
              <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
                Averages reflect tracked cities within each continent only — not
                entire continents.
              </p>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dataset.analytics.continent_comparison}>
                    <CartesianGrid
                      stroke="rgba(255,241,214,0.05)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="continent"
                      stroke="rgba(184,177,191,0.75)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                    />
                    <YAxis
                      stroke="rgba(184,177,191,0.55)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      unit="°"
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="avg_historical_christmas_temp"
                      name="Hist. Dec 25 Mean (°C)"
                      fill="#4EA192"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="avg_current_temp"
                      name="Current Avg (°C)"
                      fill="#F6D58E"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Historical & Forecast */}
        {activeTab === "history" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="mm-card p-5">
              <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
                Dec 25 Temperature Trend (2016–2025)
              </h2>
              <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
                Filtered tracked-city daily mean average (°C) — ERA5 archive
              </p>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendChart}>
                    <CartesianGrid
                      stroke="rgba(255,241,214,0.05)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="year"
                      stroke="rgba(184,177,191,0.65)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                    />
                    <YAxis
                      stroke="rgba(184,177,191,0.55)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      unit="°"
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Line
                      type="monotone"
                      dataKey="avgMean"
                      name="Mean (°C)"
                      stroke="#F6CF83"
                      strokeWidth={2.2}
                      dot={{ r: 3.5, fill: "#FFE4AC" }}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mm-card p-5">
              <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
                Dec 25 Snowfall Frequency
              </h2>
              <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
                Snowfall &gt; 0 cm ÷ valid years — not a forecast probability or
                ground snow cover
              </p>
              {snowfallFreqChart.length === 0 ? (
                <div className="flex h-[260px] items-center justify-center text-xs text-[var(--text-secondary)]">
                  No Dec 25 snowfall recorded for the selected filter.
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={snowfallFreqChart}
                      layout="vertical"
                      margin={{ left: 22, right: 16 }}
                    >
                      <CartesianGrid
                        stroke="rgba(255,241,214,0.05)"
                        horizontal={false}
                      />
                      <XAxis
                        type="number"
                        domain={[0, 100]}
                        stroke="rgba(184,177,191,0.55)"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        unit="%"
                      />
                      <YAxis
                        type="category"
                        dataKey="city"
                        width={96}
                        stroke="rgba(184,177,191,0.75)"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                      />
                      <Tooltip
                        formatter={(v) => [`${v}%`, "Frequency"]}
                        contentStyle={TOOLTIP_STYLE}
                      />
                      <Bar
                        dataKey="frequencyPct"
                        name="Snowfall Freq (%)"
                        fill="#F1F5FF"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="mm-card p-5">
              <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
                Forecast vs Baseline ({dataset.forecast.target_date ?? "N/A"})
              </h2>
              <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
                Daily forecast mean minus historical Dec 25 daily mean (°C)
              </p>
              {forecastChart.length === 0 ? (
                <div className="flex h-[260px] items-center justify-center text-xs text-[var(--text-secondary)]">
                  Forecast unavailable ({dataset.forecast.status}).
                </div>
              ) : (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={forecastChart}>
                      <CartesianGrid
                        stroke="rgba(255,241,214,0.05)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="city"
                        stroke="rgba(184,177,191,0.65)"
                        tickLine={false}
                        axisLine={false}
                        fontSize={10}
                        angle={-28}
                        textAnchor="end"
                        height={52}
                      />
                      <YAxis
                        stroke="rgba(184,177,191,0.55)"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        unit="°"
                      />
                      <ReferenceLine y={0} stroke="rgba(246,207,131,0.35)" />
                      <Tooltip
                        formatter={(v) => [
                          formatSignedTemp(Number(v)),
                          "Anomaly",
                        ]}
                        contentStyle={TOOLTIP_STYLE}
                      />
                      <Bar
                        dataKey="anomaly_celsius"
                        name="Anomaly (°C)"
                        fill="#F394A7"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="mm-card p-5">
              <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
                Coldest Cities on Dec 25, {yearFilter}
              </h2>
              <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
                Historical daily mean (°C) for selected year
              </p>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yearSnapshotChart}>
                    <CartesianGrid
                      stroke="rgba(255,241,214,0.05)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="city"
                      stroke="rgba(184,177,191,0.65)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={10}
                      angle={-28}
                      textAnchor="end"
                      height={52}
                    />
                    <YAxis
                      stroke="rgba(184,177,191,0.55)"
                      tickLine={false}
                      axisLine={false}
                      fontSize={11}
                      unit="°"
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="temp_mean"
                      name={`Dec 25, ${yearFilter}`}
                      fill="#60A5FA"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Vietnam vs World */}
        {activeTab === "vietnam" && (
          <div className="mm-card overflow-x-auto p-5">
            <h2 className="font-display text-2xl font-medium text-[var(--warm-ivory)]">
              Christmas in Vietnam vs Selected Destinations
            </h2>
            <p className="mb-4 text-[11px] text-[var(--text-secondary)]">
              Click any city to fly directly to it on the 3D Earth.
            </p>
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[rgba(255,241,214,0.1)] text-[10px] uppercase tracking-[0.16em] text-[var(--champagne)]/80">
                  <th className="py-2.5 pr-4">City</th>
                  <th className="py-2.5 pr-4">Country</th>
                  <th className="py-2.5 pr-4">Current</th>
                  <th className="py-2.5 pr-4">Hist. Dec 25 Mean</th>
                  <th className="py-2.5 pr-4">Snowfall Freq.</th>
                  <th className="py-2.5">Valid Sample</th>
                </tr>
              </thead>
              <tbody>
                {dataset.analytics.vietnam_comparison.map((row) => (
                  <tr
                    key={row.city_id}
                    onClick={() => onSelectCityOnGlobe(row.city_id)}
                    className="border-b border-[rgba(255,241,214,0.05)] last:border-0 hover:bg-[rgba(246,207,131,0.06)] transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 pr-4 font-medium text-[var(--warm-ivory)]">
                      {row.city}
                    </td>
                    <td className="py-2.5 pr-4 text-[var(--text-secondary)]">
                      {row.country}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">
                      {formatTemp(row.current_temperature)}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-[var(--champagne-light)]">
                      {formatTemp(row.mean_christmas_temp)}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">
                      {formatPercent(row.snowfall_frequency, 0)}
                    </td>
                    <td className="py-2.5 tabular-nums text-[var(--text-secondary)]">
                      {row.snow_days}/{row.valid_snow_years} yrs
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Attribution footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[rgba(255,241,214,0.08)] pt-4 text-[11px] text-[var(--text-secondary)]">
          <span>
            Sources: Open-Meteo &amp; ERA5 (CC BY 4.0) · Wikipedia (CC BY-SA
            4.0) · Natural Earth (Public Domain)
          </span>
          <span className="tabular-nums">
            DQ: {dataset.dataQuality.status} (
            {dataset.dataQuality.rows_accepted} accepted /{" "}
            {dataset.dataQuality.rows_rejected} rejected)
          </span>
        </footer>
      </div>
    </div>
  );
}
