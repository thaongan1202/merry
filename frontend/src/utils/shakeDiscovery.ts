import type {
  City,
  CityHistoricalStat,
  CurrentWeather,
  MerryMetricsDataset,
} from "../types";

export type SkyMood = "twilight" | "aurora" | "tropical";

export interface ShakeDiscovery {
  city: City;
  current: CurrentWeather | null;
  histStat: CityHistoricalStat | null;
  highlightTag: string;
  year: number;
  yearSnowCount: number;
  yearAvgTemp: number | null;
  skyMood: SkyMood;
}

const FEATURED_STORY_IDS = [
  "vn_ho_chi_minh_city",
  "fi_rovaniemi",
  "vn_hanoi",
  "jp_tokyo",
  "au_sydney",
  "fr_paris",
  "vn_da_lat",
  "is_reykjavik",
  "us_new_york",
  "vn_sa_pa",
  "br_rio_de_janeiro",
  "ch_zurich",
  "vn_da_nang",
  "kr_seoul",
  "nz_auckland",
  "gb_london",
  "ca_quebec_city",
  "sg_singapore",
  "at_vienna",
  "za_cape_town",
];

function classifySkyMood(city: City, current: CurrentWeather | null): SkyMood {
  const temp = current?.temperature ?? null;
  if (
    Math.abs(city.latitude) >= 58 ||
    (current?.snowfall ?? 0) > 0 ||
    (temp !== null && temp <= 2)
  ) {
    return "aurora";
  }
  if (temp !== null && temp >= 20) {
    return "tropical";
  }
  return "twilight";
}

/**
 * Builds an ordered surprise deck from REAL verified datasets.
 * Balances extremes (coldest/warmest/snowing), Vietnamese cities,
 * and iconic global Christmas destinations — zero fabricated stats.
 */
export function buildShakeDeck(dataset: MerryMetricsDataset): ShakeDiscovery[] {
  const cityById = new Map(dataset.cities.map((c) => [c.city_id, c]));
  const currentById = new Map(
    dataset.currentWeather.map((w) => [w.city_id, w]),
  );
  const histStatById = new Map(
    (dataset.analytics.city_historical_stats ?? []).map((s) => [s.city_id, s]),
  );

  // Precompute real annual Dec 25 summaries for pairing with each shake
  const years = dataset.metadata.historical_year_range?.years ?? [
    2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
  ];
  const yearStats = new Map<
    number,
    { snowCount: number; avgTemp: number | null }
  >();
  for (const yr of years) {
    const rows = dataset.historicalWeather.filter((r) => r.year === yr);
    const snowCount = rows.filter((r) => (r.snowfall_sum ?? 0) > 0).length;
    const temps = rows
      .map((r) => r.temp_mean)
      .filter((t): t is number => t !== null);
    const avgTemp =
      temps.length > 0 ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
    yearStats.set(yr, { snowCount, avgTemp });
  }

  const ordered: Array<{ cityId: string; tag: string }> = [];
  const seen = new Set<string>();

  const pushUnique = (cityId: string | undefined, tag: string) => {
    if (!cityId || seen.has(cityId) || !cityById.has(cityId)) return;
    seen.add(cityId);
    ordered.push({ cityId, tag });
  };

  // Real-time extremes first
  pushUnique(dataset.analytics.top_coldest[0]?.city_id, "Coldest right now");
  pushUnique(dataset.analytics.currently_snowing[0]?.city_id, "Snowing now");
  pushUnique(dataset.analytics.top_hottest[0]?.city_id, "Warmest right now");

  // Curated story cities (including Vietnam & iconic destinations)
  for (const cid of FEATURED_STORY_IDS) {
    const city = cityById.get(cid);
    if (!city) continue;
    let tag = "Christmas highlight";
    if (city.country_code === "VN") tag = "Vietnam spotlight";
    else if (city.continent === "Oceania" || city.latitude < -20)
      tag = "Summer Christmas";
    else if (city.latitude >= 60) tag = "Arctic circle wonder";
    else if (city.continent === "Europe") tag = "Classic winter market";
    else if (city.continent === "Asia") tag = "Winter illumination";
    pushUnique(cid, tag);
  }

  // Fallback: top coldest & hottest backups if dataset changes
  for (const item of dataset.analytics.top_coldest.slice(1, 5)) {
    pushUnique(item.city_id, "Chilly destination");
  }
  for (const item of dataset.analytics.top_hottest.slice(1, 5)) {
    pushUnique(item.city_id, "Sunny Christmas");
  }

  return ordered.map(({ cityId, tag }, idx) => {
    const city = cityById.get(cityId)!;
    const current = currentById.get(cityId) ?? null;
    const histStat = histStatById.get(cityId) ?? null;
    const year =
      years[(years.length - 1 - (idx % years.length)) % years.length];
    const yStat = yearStats.get(year) ?? { snowCount: 0, avgTemp: null };
    return {
      city,
      current,
      histStat,
      highlightTag: tag,
      year,
      yearSnowCount: yStat.snowCount,
      yearAvgTemp: yStat.avgTemp,
      skyMood: classifySkyMood(city, current),
    };
  });
}
