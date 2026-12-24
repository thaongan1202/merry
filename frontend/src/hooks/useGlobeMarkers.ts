import { useMemo } from "react";
import { SELECTED_MARKER_COLOR } from "../constants/config";
import type {
  City,
  CurrentWeather,
  GlobeMarker,
  HistoricalWeather,
  TimeMachineMode,
} from "../types";
import { getSnowfallColor, getTemperatureColor } from "../utils/formatters";

interface BuildMarkersOptions {
  cities: City[];
  currentWeather: CurrentWeather[];
  historicalWeather: HistoricalWeather[];
  selectedCityId: string | null;
  historicalYear?: number | null;
  timeMachineMode?: TimeMachineMode;
}

export function useGlobeMarkers({
  cities,
  currentWeather,
  historicalWeather,
  selectedCityId,
  historicalYear = null,
  timeMachineMode = "temperature",
}: BuildMarkersOptions): GlobeMarker[] {
  const currentByCity = useMemo(() => {
    const map = new Map<string, CurrentWeather>();
    for (const row of currentWeather) {
      map.set(row.city_id, row);
    }
    return map;
  }, [currentWeather]);

  const histByCityYear = useMemo(() => {
    const map = new Map<string, HistoricalWeather>();
    for (const row of historicalWeather) {
      map.set(`${row.city_id}::${row.year}`, row);
    }
    return map;
  }, [historicalWeather]);

  return useMemo(() => {
    return cities.map((city): GlobeMarker => {
      const isSelected = city.city_id === selectedCityId;

      if (historicalYear !== null) {
        const hist = histByCityYear.get(`${city.city_id}::${historicalYear}`);
        const temp = hist?.temp_mean ?? null;
        const snow = hist?.snowfall_sum ?? null;
        const isSnowing = snow !== null && snow > 0;
        const isMissing =
          timeMachineMode === "temperature" ? temp === null : snow === null;
        const baseColor =
          timeMachineMode === "temperature"
            ? getTemperatureColor(temp)
            : getSnowfallColor(snow);
        return {
          city_id: city.city_id,
          city: city.city,
          country: city.country,
          continent: city.continent,
          lat: city.latitude,
          lng: city.longitude,
          temperature: temp,
          snowfall: snow,
          weather_description:
            hist?.weather_description ?? "No historical record",
          color: isSelected ? SELECTED_MARKER_COLOR : baseColor,
          radius: isSelected ? 0.85 : isSnowing ? 0.62 : 0.45,
          altitude: isSelected
            ? 0.14
            : timeMachineMode === "snowfall" && snow && snow > 0
              ? Math.min(0.16, 0.03 + snow * 0.012)
              : isSnowing
                ? 0.055
                : 0.02,
          isSelected,
          isSnowing,
          isMissing,
          mode:
            timeMachineMode === "temperature"
              ? "historical-temperature"
              : "historical-snowfall",
        };
      }

      const cur = currentByCity.get(city.city_id);
      const temp = cur?.temperature ?? null;
      const snow = cur?.snowfall ?? null;
      const isSnowing = snow !== null && snow > 0;
      const isMissing = temp === null;
      const baseColor = getTemperatureColor(temp);
      return {
        city_id: city.city_id,
        city: city.city,
        country: city.country,
        continent: city.continent,
        lat: city.latitude,
        lng: city.longitude,
        temperature: temp,
        snowfall: snow,
        weather_description: cur?.weather_description ?? "Unavailable",
        color: isSelected ? SELECTED_MARKER_COLOR : baseColor,
        radius: isSelected ? 0.85 : isSnowing ? 0.65 : 0.45,
        altitude: isSelected ? 0.14 : isSnowing ? 0.065 : 0.02,
        isSelected,
        isSnowing,
        isMissing,
        mode: "current",
      };
    });
  }, [
    cities,
    currentByCity,
    histByCityYear,
    historicalYear,
    selectedCityId,
    timeMachineMode,
  ]);
}
