import type { City, CurrentWeather } from "../types";

export type SceneId =
  | "vietnam"
  | "arctic-nordic"
  | "europe-market"
  | "north-america"
  | "east-asia"
  | "tropical-asia"
  | "southern-summer"
  | "heritage-oasis";

export type SceneAtmosphere = "snow" | "rain" | "bokeh" | "stars";

export interface CitySceneMeta {
  id: SceneId;
  imageUrl: string;
  label: string;
  caption: string;
  atmosphere: SceneAtmosphere;
  accentColor: string;
  isIllustrativeSnow: boolean;
  hasAurora?: boolean;
  imagePosition?: string;
}

const NORDIC_AND_ARCTIC = new Set([
  "FI",
  "NO",
  "SE",
  "IS",
  "GL",
  "SJ",
  "FO",
  "MN",
  "RU",
]);

const EAST_ASIA = new Set(["JP", "KR", "KP", "CN", "TW", "HK", "MO"]);

const TROPICAL_ASIA_PACIFIC = new Set([
  "TH",
  "SG",
  "MY",
  "ID",
  "PH",
  "KH",
  "LA",
  "MM",
  "BN",
  "TL",
  "IN",
  "LK",
  "MV",
  "BD",
  "FJ",
  "WS",
  "TO",
  "VU",
  "SB",
  "PW",
  "FM",
  "MH",
  "KI",
  "TV",
  "GU",
  "MP",
  "AS",
  "CK",
  "PF",
  "NC",
  "PG",
  "PR",
  "CU",
  "DO",
  "JM",
  "HT",
  "BS",
  "BB",
  "LC",
  "GD",
  "TT",
  "AG",
  "KN",
  "DM",
  "VC",
  "CR",
  "PA",
  "BZ",
  "GT",
  "HN",
  "SV",
  "NI",
]);

const SOUTHERN_SUMMER = new Set([
  "AU",
  "NZ",
  "AR",
  "BR",
  "CL",
  "UY",
  "PY",
  "ZA",
  "NA",
  "BW",
  "MU",
  "SC",
]);

const NORTH_AMERICA = new Set(["US", "CA", "BM", "PM"]);

const SCENE_CATALOG: Record<
  SceneId,
  Omit<CitySceneMeta, "atmosphere" | "isIllustrativeSnow">
> = {
  vietnam: {
    id: "vietnam",
    imageUrl: "/scenes/scene-vietnam.webp",
    label: "Vietnamese Twilight Christmas",
    caption: "Warm fairy lights, star lanterns, and cozy evening streets",
    accentColor: "#F6D58E",
  },
  "arctic-nordic": {
    id: "arctic-nordic",
    imageUrl: "/scenes/scene-north-america.webp",
    label: "Snowy Nordic Village",
    caption: "Frosted winter village under shimmering northern lights",
    accentColor: "#93C5FD",
    hasAurora: true,
    imagePosition: "50% 62%",
  },
  "europe-market": {
    id: "europe-market",
    imageUrl: "/scenes/scene-europe-market.webp",
    label: "European Christmas Market",
    caption: "Timber chalets, pine garlands, and golden square lamps",
    accentColor: "#F394A7",
  },
  "north-america": {
    id: "north-america",
    imageUrl: "/scenes/scene-north-america.webp",
    label: "Town Square Christmas",
    caption: "Giant plaza evergreen, wreaths, and glowing brownstones",
    accentColor: "#F6D58E",
  },
  "east-asia": {
    id: "east-asia",
    imageUrl: "/scenes/scene-east-asia.webp",
    label: "Winter Illumination District",
    caption: "Golden tree canopies and glowing evening lanterns",
    accentColor: "#FFE8B8",
  },
  "tropical-asia": {
    id: "tropical-asia",
    imageUrl: "/scenes/scene-tropical-asia.webp",
    label: "Tropical Harbor Christmas",
    caption: "Starlit palms and shimmering coastal fairy lights",
    accentColor: "#7FE5C0",
  },
  "southern-summer": {
    id: "southern-summer",
    imageUrl: "/scenes/scene-southern-summer.webp",
    label: "Summer Dusk Christmas",
    caption: "Coastal boardwalk picnic under mauve twilight skies",
    accentColor: "#F6D58E",
  },
  "heritage-oasis": {
    id: "heritage-oasis",
    imageUrl: "/scenes/scene-heritage-oasis.webp",
    label: "Starry Heritage Courtyard",
    caption: "Warm lantern arches and fairy-lit palms at dusk",
    accentColor: "#F394A7",
  },
};

function isRainCode(code: number | null | undefined): boolean {
  if (code === null || code === undefined) return false;
  return (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  );
}

/**
 * Matches each of the 245 tracked cities to a cozy regional Christmas scene
 * and an HONEST atmospheric overlay driven solely by real current weather data.
 */
export function resolveCityScene(
  city: City,
  current: CurrentWeather | null,
): CitySceneMeta {
  const cc = (city.country_code || "").toUpperCase();
  const temp = current?.temperature ?? null;
  const snowfall = current?.snowfall ?? 0;
  const precip = current?.precipitation ?? 0;
  const isActuallySnowing =
    snowfall > 0 || (temp !== null && temp <= 0.5 && precip > 0);
  const isActuallyRaining =
    !isActuallySnowing && (precip > 0 || isRainCode(current?.weather_code));

  let id: SceneId;

  if (cc === "VN") {
    // Sa Pa actually freezing/snowing switches to frosty village; otherwise iconic VN twilight!
    id =
      isActuallySnowing || (temp !== null && temp <= 3)
        ? "arctic-nordic"
        : "vietnam";
  } else if (
    NORDIC_AND_ARCTIC.has(cc) ||
    Math.abs(city.latitude) >= 60 ||
    isActuallySnowing ||
    (temp !== null && temp <= -4)
  ) {
    id = "arctic-nordic";
  } else if (EAST_ASIA.has(cc)) {
    id = "east-asia";
  } else if (NORTH_AMERICA.has(cc)) {
    id = "north-america";
  } else if (
    SOUTHERN_SUMMER.has(cc) ||
    (city.latitude < -18 && temp !== null && temp >= 16)
  ) {
    id = "southern-summer";
  } else if (TROPICAL_ASIA_PACIFIC.has(cc)) {
    id = "tropical-asia";
  } else if (city.continent === "Europe") {
    id = "europe-market";
  } else if (city.continent === "South America") {
    id = temp !== null && temp >= 18 ? "southern-summer" : "europe-market";
  } else {
    // Africa, Middle East, Central/West Asia
    id = "heritage-oasis";
  }

  const base = SCENE_CATALOG[id];
  const atmosphere: SceneAtmosphere = isActuallySnowing
    ? "snow"
    : isActuallyRaining
      ? "rain"
      : temp !== null && temp >= 16
        ? "bokeh"
        : "stars";

  return {
    ...base,
    atmosphere,
    isIllustrativeSnow: id === "arctic-nordic" && !isActuallySnowing,
  };
}
