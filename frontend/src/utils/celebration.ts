import { DateTime } from "luxon";

export interface CelebrationCityInput {
  city_id: string;
  city: string;
  country: string;
  timezone: string;
  lat: number;
  lng: number;
}

export interface CelebrationEvent {
  id: string;
  year: number;
  cities: CelebrationCityInput[];
  title: string;
  subtitle: string;
}

/**
 * Determine which cities are currently in local December 25 (keyed as city_id::year).
 */
export function getCurrentlyCelebratingKeys(
  cities: CelebrationCityInput[],
  nowUtcMs: number,
): Map<string, { city: CelebrationCityInput; year: number }> {
  const map = new Map<string, { city: CelebrationCityInput; year: number }>();
  const utc = DateTime.fromMillis(nowUtcMs, { zone: "utc" });
  for (const city of cities) {
    const local = utc.setZone(city.timezone);
    if (!local.isValid) continue;
    if (local.month === 12 && local.day === 25) {
      map.set(`${city.city_id}::${local.year}`, { city, year: local.year });
    }
  }
  return map;
}

/**
 * Detect newly arrived Christmas midnight transitions between ticks.
 * Already-celebrating cities passed in `alreadySeenKeys` are never replayed,
 * preventing alert spam on initial page load or React rerenders.
 */
export function detectNewChristmasArrivals(
  cities: CelebrationCityInput[],
  alreadySeenKeys: Set<string>,
  nowUtcMs: number,
): { event: CelebrationEvent | null; nextSeenKeys: Set<string> } {
  const active = getCurrentlyCelebratingKeys(cities, nowUtcMs);
  const nextSeen = new Set(alreadySeenKeys);
  const newlyArrived: Array<{ city: CelebrationCityInput; year: number }> = [];

  for (const [key, entry] of active) {
    if (!alreadySeenKeys.has(key)) {
      nextSeen.add(key);
      newlyArrived.push(entry);
    }
  }

  if (newlyArrived.length === 0) {
    return { event: null, nextSeenKeys: nextSeen };
  }

  const groupCities = newlyArrived.map((e) => e.city);
  const year = newlyArrived[0].year;
  const first = groupCities[0];
  const title =
    groupCities.length === 1
      ? `Merry Christmas, ${first.city}!`
      : `Merry Christmas, ${first.city} & ${groupCities.length - 1} more!`;
  const subtitle =
    groupCities.length === 1
      ? `Christmas has just arrived in ${first.country}.`
      : `Local midnight has arrived in ${groupCities
          .slice(0, 3)
          .map((c) => c.city)
          .join(", ")}${groupCities.length > 3 ? "…" : ""}.`;

  return {
    event: {
      id: `${year}-${groupCities.map((c) => c.city_id).join(",")}`,
      year,
      cities: groupCities,
      title,
      subtitle,
    },
    nextSeenKeys: nextSeen,
  };
}
