import { z } from "zod";
import { IDENTIFYING_USER_AGENT } from "@/server/user-agent";
import type {
  CurrentWeather,
  WeatherCondition,
  WeatherProvider,
} from "./types";

const ENDPOINT = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
const MIN_CACHE_MS = 30 * 60_000;
// Upper bound on an Expires header, so a bad value cannot pin a forecast for days.
const MAX_CACHE_MS = 6 * 60 * 60_000;
const CACHE_MAX_ENTRIES = 500;
const REQUEST_TIMEOUT_MS = 5_000;

const Summary = z
  .object({ summary: z.object({ symbol_code: z.string() }).optional() })
  .optional();

const Forecast = z.object({
  properties: z.object({
    timeseries: z
      .array(
        z.object({
          time: z.string(),
          data: z.object({
            instant: z.object({
              details: z.object({ air_temperature: z.number() }),
            }),
            next_1_hours: Summary,
            next_6_hours: Summary,
            next_12_hours: Summary,
          }),
        }),
      )
      .min(1),
  }),
});
type Forecast = z.infer<typeof Forecast>;

export class WeatherUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "WeatherUnavailableError";
  }
}

/**
 * Maps a MET Norway symbol code (e.g. "lightrainshowers_day") to our condition.
 * Sleet counts as rain: for a walk it is wet rather than snowy.
 */
export function conditionFromSymbol(
  symbol: string | undefined,
): WeatherCondition {
  if (!symbol) return "unknown";
  const base = symbol.replace(/_(day|night|polartwilight)$/, "");
  if (base.includes("thunder")) return "storm";
  if (base.includes("snow")) return "snow";
  if (base.includes("rain") || base.includes("sleet")) return "rain";
  if (base === "clearsky" || base === "fair") return "clear";
  if (base === "partlycloudy" || base === "cloudy" || base === "fog") {
    return "cloudy";
  }
  return "unknown";
}

/** ≈ 1 km cell: coordinates rounded to 2 decimals (MET allows at most 4). */
function roundCell(value: number): number {
  return Math.round(value * 100) / 100;
}

function pickCurrent(forecast: Forecast, now: number): CurrentWeather {
  const series = forecast.properties.timeseries;
  // The last step that has started; before the first step, the first one.
  let step = series[0]!;
  for (const candidate of series) {
    if (Date.parse(candidate.time) <= now) step = candidate;
    else break;
  }
  const { data } = step;
  const symbol =
    data.next_1_hours?.summary?.symbol_code ??
    data.next_6_hours?.summary?.symbol_code ??
    data.next_12_hours?.summary?.symbol_code;
  return {
    tempC: data.instant.details.air_temperature,
    condition: conditionFromSymbol(symbol),
  };
}

/**
 * Current weather from MET Norway Locationforecast (compact), free under CC BY 4.0
 * (attribution in the Now UI). Per their terms (api.met.no/doc/TermsOfService):
 * an identifying User-Agent, at most 4 decimals, and no repeat before `Expires`.
 * Responses are cached in memory per ≈ 1 km cell for 30 min, or until `Expires`
 * when that is later; the step for "now" is picked at call time.
 */
export class MetNoWeatherProvider implements WeatherProvider {
  private readonly fetchImpl: typeof fetch;
  private readonly clock: () => number;
  private readonly cache = new Map<
    string,
    { expiresAt: number; forecast: Forecast }
  >();

  constructor(options: { fetch?: typeof fetch; clock?: () => number } = {}) {
    this.fetchImpl = options.fetch ?? fetch;
    this.clock = options.clock ?? Date.now;
  }

  async current(lat: number, lng: number): Promise<CurrentWeather> {
    const cellLat = roundCell(lat);
    const cellLng = roundCell(lng);
    const key = `${cellLat},${cellLng}`;
    const now = this.clock();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > now) {
      return pickCurrent(cached.forecast, now);
    }

    const { forecast, expires } = await this.fetchForecast(cellLat, cellLng);
    const untilExpires = expires === null ? 0 : expires - now;
    const ttl = Math.min(MAX_CACHE_MS, Math.max(MIN_CACHE_MS, untilExpires));
    this.cache.delete(key);
    this.cache.set(key, { expiresAt: now + ttl, forecast });
    for (const oldest of this.cache.keys()) {
      if (this.cache.size <= CACHE_MAX_ENTRIES) break;
      this.cache.delete(oldest);
    }
    return pickCurrent(forecast, now);
  }

  private async fetchForecast(
    lat: number,
    lng: number,
  ): Promise<{ forecast: Forecast; expires: number | null }> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${ENDPOINT}?lat=${lat}&lon=${lng}`, {
        headers: {
          "user-agent": IDENTIFYING_USER_AGENT,
          accept: "application/json",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new WeatherUnavailableError("MET Norway request failed", {
        cause: error,
      });
    }
    if (response.status !== 200) {
      throw new WeatherUnavailableError(
        `MET Norway answered ${response.status}`,
      );
    }
    const forecast = Forecast.safeParse(
      await response.json().catch(() => null),
    );
    if (!forecast.success) {
      throw new WeatherUnavailableError("MET Norway answer not understood");
    }
    const expires = Date.parse(response.headers.get("expires") ?? "");
    return {
      forecast: forecast.data,
      expires: Number.isNaN(expires) ? null : expires,
    };
  }
}
