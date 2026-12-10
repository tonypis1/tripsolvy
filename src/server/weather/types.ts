export type WeatherCondition =
  "clear" | "cloudy" | "rain" | "snow" | "storm" | "unknown";

export type CurrentWeather = { tempC: number; condition: WeatherCondition };

export interface WeatherProvider {
  /** Weather now at the point. Throws when the source is unavailable. */
  current(lat: number, lng: number): Promise<CurrentWeather>;
}
