import type { CurrentWeather, WeatherProvider } from "./types";

/** Deterministic WeatherProvider for local runs and tests. */
export class FakeWeatherProvider implements WeatherProvider {
  readonly calls: { lat: number; lng: number }[] = [];
  private readonly result: CurrentWeather;

  constructor(result: CurrentWeather = { tempC: 18, condition: "clear" }) {
    this.result = result;
  }

  async current(lat: number, lng: number): Promise<CurrentWeather> {
    this.calls.push({ lat, lng });
    return { ...this.result };
  }
}
