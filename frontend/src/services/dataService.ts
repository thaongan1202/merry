import type {
  AnalyticsPayload,
  City,
  CurrentWeather,
  DataMetadata,
  DataQualityReport,
  ForecastPayload,
  HistoricalWeather,
  MerryMetricsDataset,
} from "../types";

const DATA_BASE_URL = "/data";

function assertObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid JSON structure for ${label}: expected an object.`);
  }
  return value as Record<string, unknown>;
}

function assertArray<T>(value: unknown, label: string): T[] {
  if (!Array.isArray(value)) {
    throw new Error(`Invalid JSON structure for ${label}: expected an array.`);
  }
  return value as T[];
}

async function fetchJson<T>(filename: string): Promise<T> {
  const response = await fetch(`${DATA_BASE_URL}/${filename}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      `Failed to load ${filename}: HTTP ${response.status} ${response.statusText}`,
    );
  }
  return (await response.json()) as T;
}

export async function loadMerryMetricsDataset(): Promise<MerryMetricsDataset> {
  const [
    citiesRaw,
    currentRaw,
    historicalRaw,
    forecastRaw,
    analyticsRaw,
    metadataRaw,
    qualityRaw,
  ] = await Promise.all([
    fetchJson<unknown>("cities.json"),
    fetchJson<unknown>("current_weather.json"),
    fetchJson<unknown>("historical_weather.json"),
    fetchJson<unknown>("christmas_forecast.json"),
    fetchJson<unknown>("analytics.json"),
    fetchJson<unknown>("metadata.json"),
    fetchJson<unknown>("data_quality.json"),
  ]);

  const citiesObj = assertObject(citiesRaw, "cities.json");
  const currentObj = assertObject(currentRaw, "current_weather.json");
  const histObj = assertObject(historicalRaw, "historical_weather.json");
  const forecastObj = assertObject(forecastRaw, "christmas_forecast.json");
  const analyticsObj = assertObject(analyticsRaw, "analytics.json");
  const metadataObj = assertObject(metadataRaw, "metadata.json");
  const qualityObj = assertObject(qualityRaw, "data_quality.json");

  const cities = assertArray<City>(citiesObj.cities, "cities.json#cities");
  const currentWeather = assertArray<CurrentWeather>(
    currentObj.records,
    "current_weather.json#records",
  );
  const historicalWeather = assertArray<HistoricalWeather>(
    histObj.records,
    "historical_weather.json#records",
  );
  assertArray(forecastObj.records, "christmas_forecast.json#records");
  assertArray(
    analyticsObj.city_historical_stats,
    "analytics.json#city_historical_stats",
  );

  // Validate essential coordinates on cities.
  for (const city of cities) {
    if (
      typeof city.latitude !== "number" ||
      typeof city.longitude !== "number" ||
      !city.timezone
    ) {
      throw new Error(`Invalid city record: ${city.city_id ?? "unknown"}`);
    }
  }

  return {
    cities,
    currentWeather,
    historicalWeather,
    forecast: forecastObj as unknown as ForecastPayload,
    analytics: analyticsObj as unknown as AnalyticsPayload,
    metadata: metadataObj as unknown as DataMetadata,
    dataQuality: qualityObj as unknown as DataQualityReport,
  };
}
