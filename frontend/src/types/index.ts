// Provisional contracts pending Phase 1 source review. Dates use ISO 8601.
export interface City {
  city_id: string;
  city: string;
  country: string;
  country_code: string;
  continent: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
}
export interface CurrentWeather {
  city_id: string;
  observed_at: string;
  temperature: number | null;
  apparent_temperature: number | null;
  humidity: number | null;
  wind_speed: number | null;
  snowfall: number | null;
  weather_code: number | null;
}
export interface HistoricalWeather {
  city_id: string;
  date: string;
  temp_min: number | null;
  temp_max: number | null;
  temp_mean: number | null;
  snowfall_sum: number | null;
  precipitation_sum: number | null;
}
export interface ChristmasStatistics {
  city_id: string;
  years_observed: number;
  mean_christmas_temperature: number | null;
}
export interface DataMetadata {
  generated_at: string;
  sources: string[];
  schema_version: string;
}
