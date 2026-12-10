import "server-only";
import { serverEnv } from "@/env/server";
import { FakeWeatherProvider } from "./fake";
import { MetNoWeatherProvider } from "./metno";
import type { WeatherProvider } from "./types";

export type {
  CurrentWeather,
  WeatherCondition,
  WeatherProvider,
} from "./types";

// One instance per server process, so the in-memory forecast cache is shared.
let instance: WeatherProvider | undefined;

/** The provider selected by WEATHER_PROVIDER (MET Norway on Vercel). */
export function getWeatherProvider(): WeatherProvider {
  instance ??=
    serverEnv.WEATHER_PROVIDER === "metno"
      ? new MetNoWeatherProvider()
      : new FakeWeatherProvider();
  return instance;
}
