// Data contracts matching exported static JSON files in frontend/public/data/.
// All timestamps are UTC ISO-8601 strings; local calendar dates are YYYY-MM-DD.

export interface City {
  city_id: string;
  city: string;
  country: string;
  country_code: string;
  continent: string | null;
  category: string;
  latitude: number;
  longitude: number;
  elevation: number | null;
  timezone: string;
  population: number | null;
  source: string;
  source_url: string;
  geocoding_status: string;
  geocoding_override_reason: string | null;
}

export interface CurrentWeather {
  city_id: string;
  observed_at: string;
  retrieved_at: string;
  interval_seconds: number | null;
  temperature: number | null;
  apparent_temperature: number | null;
  humidity: number | null;
  wind_speed: number | null;
  snowfall: number | null;
  precipitation: number | null;
  weather_code: number | null;
  weather_description: string;
}

export interface HistoricalWeather {
  city_id: string;
  christmas_date: string;
  year: number;
  temp_min: number | null;
  temp_mean: number | null;
  temp_max: number | null;
  snowfall_sum: number | null;
  precipitation_sum: number | null;
  weather_code: number | null;
  weather_description: string;
  retrieved_at: string | null;
}

export interface ChristmasForecast {
  city_id: string;
  forecast_date: string;
  year: number;
  temp_min: number | null;
  temp_mean: number | null;
  temp_max: number | null;
  snowfall_sum: number | null;
  precipitation_sum: number | null;
  weather_code: number | null;
  weather_description: string;
  retrieved_at: string | null;
}

export interface RankedCityRow {
  city_id: string;
  city: string;
  country: string;
  continent: string | null;
  temperature: number | null;
  apparent_temperature?: number | null;
  humidity?: number | null;
  snowfall?: number | null;
  weather_code?: number | null;
  weather_description: string;
  observed_at: string;
}

export interface CityHistoricalStat {
  city_id: string;
  city: string;
  country: string;
  continent: string | null;
  category: string;
  years_observed: number;
  temp_valid_years: number;
  mean_christmas_temp: number | null;
  min_christmas_mean_temp: number | null;
  max_christmas_mean_temp: number | null;
  absolute_min_temp: number | null;
  absolute_max_temp: number | null;
  snow_days: number;
  valid_snow_years: number;
  snowfall_frequency: number | null;
  avg_snowfall_cm: number | null;
  coldest_year: number | null;
  warmest_year: number | null;
  temp_trend_per_decade: number | null;
}

export interface YearlyGlobalTrend {
  year: number;
  cities_observed: number;
  temp_valid_count: number;
  avg_temp_mean: number | null;
  avg_temp_min: number | null;
  avg_temp_max: number | null;
  snow_valid_count: number;
  cities_with_snowfall: number;
  tracked_snowfall_share: number | null;
}

export interface ContinentComparisonRow {
  continent: string;
  tracked_cities: number;
  current_temp_sample_size: number;
  avg_current_temp: number | null;
  avg_historical_christmas_temp: number | null;
  currently_snowing_cities: number;
  pooled_historical_snowfall_frequency: number | null;
  total_valid_snow_observations: number;
}

export interface VietnamComparisonRow {
  city_id: string;
  city: string;
  country: string;
  continent: string | null;
  category: string;
  current_temperature: number | null;
  current_snowfall: number | null;
  mean_christmas_temp: number | null;
  temp_valid_years: number;
  snow_days: number;
  valid_snow_years: number;
  snowfall_frequency: number | null;
}

export interface ForecastVsBaselineRow {
  city_id: string;
  city: string;
  country: string;
  continent: string | null;
  forecast_date: string;
  forecast_temp_min: number | null;
  forecast_temp_mean: number | null;
  forecast_temp_max: number | null;
  forecast_snowfall_sum: number | null;
  forecast_precipitation_sum: number | null;
  forecast_weather_description: string;
  hist_mean_temp: number | null;
  temp_valid_years: number;
  anomaly_celsius: number | null;
  anomaly_label: "warmer" | "colder" | "near_average" | "unavailable";
}

export interface HistoricalExtremeRecord {
  record_type: "coldest" | "warmest";
  city_id: string;
  city: string;
  country: string;
  year: number;
  christmas_date: string;
  temp_mean: number | null;
  temp_min: number | null;
  temp_max: number | null;
  snowfall_sum: number | null;
}

export interface DatasetFreshness {
  tracked_cities: number;
  cities_with_current: number;
  historical_records: number;
  historical_years_count: number;
  forecast_records: number;
  latest_observed_at: string | null;
  latest_retrieved_at: string | null;
}

export interface AnalyticsPayload {
  schema_version: string;
  generated_at: string;
  top_coldest: RankedCityRow[];
  top_hottest: RankedCityRow[];
  currently_snowing: RankedCityRow[];
  city_historical_stats: CityHistoricalStat[];
  yearly_global_trends: YearlyGlobalTrend[];
  continent_comparison: ContinentComparisonRow[];
  vietnam_comparison: VietnamComparisonRow[];
  forecast_vs_baseline: ForecastVsBaselineRow[];
  historical_coldest_record: HistoricalExtremeRecord | null;
  historical_warmest_record: HistoricalExtremeRecord | null;
  dataset_freshness: DatasetFreshness;
}

export interface DataSourceInfo {
  id: string;
  name: string;
  url: string;
  license: string;
  role: string;
  attribution: string;
}

export interface DataMetadata {
  schema_version: string;
  generated_at: string;
  last_successful_update: string;
  historical_year_range: {
    start: number;
    end: number;
    years: number[];
  };
  tracked_city_count: number;
  valid_city_count: number;
  failed_city_count: number;
  data_sources: DataSourceInfo[];
  measurement_units: Record<string, string>;
  data_freshness: {
    latest_observed_at: string | null;
    latest_retrieved_at: string | null;
    stale_threshold_hours: number;
  };
  coverage: {
    current_cities_covered: number;
    current_coverage_pct: number;
    historical_expected_rows: number;
    historical_actual_rows: number;
    historical_coverage_pct: number;
    forecast_status: string;
    forecast_target_date: string | null;
    forecast_cities_covered: number;
  };
  statistical_notes: Record<string, string>;
}

export interface DataQualityReport {
  executed_at: string;
  status: string;
  rows_received: number;
  rows_accepted: number;
  rows_rejected: number;
  duplicate_counts: Record<string, number>;
  missing_values: Record<string, number>;
  stale_current_records: number;
  failed_cities: string[];
  coverage: Record<string, number | string | null>;
  warning_count: number;
  warnings: Array<Record<string, unknown>>;
}

export interface ForecastPayload {
  schema_version: string;
  generated_at: string;
  status: string;
  target_date: string | null;
  retrieved_at: string | null;
  days_until_target: number | null;
  max_horizon_days: number;
  record_count: number;
  records: ChristmasForecast[];
}

export interface MerryMetricsDataset {
  cities: City[];
  currentWeather: CurrentWeather[];
  historicalWeather: HistoricalWeather[];
  forecast: ForecastPayload;
  analytics: AnalyticsPayload;
  metadata: DataMetadata;
  dataQuality: DataQualityReport;
}

export type AppRoute = "explore" | "time-machine" | "analytics" | "compare";
export type TimeMachineMode = "temperature" | "snowfall";

export interface GlobeMarker {
  city_id: string;
  city: string;
  country: string;
  continent: string | null;
  lat: number;
  lng: number;
  temperature: number | null;
  snowfall: number | null;
  weather_description: string;
  color: string;
  radius: number;
  altitude: number;
  isSelected: boolean;
  isSnowing: boolean;
  isMissing: boolean;
  mode: "current" | "historical-temperature" | "historical-snowfall";
}
