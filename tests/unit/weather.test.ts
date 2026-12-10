import { describe, expect, it, vi } from "vitest";
import { brand } from "@/config/brand";
import { FakeWeatherProvider } from "@/server/weather/fake";
import {
  MetNoWeatherProvider,
  conditionFromSymbol,
} from "@/server/weather/metno";

const NOW = Date.parse("2026-12-09T12:20:00Z");

function forecast(symbol = "partlycloudy_day") {
  return {
    properties: {
      timeseries: [
        {
          time: "2026-12-09T11:00:00Z",
          data: {
            instant: { details: { air_temperature: 13.1 } },
            next_1_hours: { summary: { symbol_code: "clearsky_day" } },
          },
        },
        {
          time: "2026-12-09T12:00:00Z",
          data: {
            instant: { details: { air_temperature: 14.2 } },
            next_1_hours: { summary: { symbol_code: symbol } },
          },
        },
        {
          time: "2026-12-09T13:00:00Z",
          data: {
            instant: { details: { air_temperature: 15.0 } },
            next_1_hours: { summary: { symbol_code: "rain" } },
          },
        },
      ],
    },
  };
}

function setup(response: () => Response) {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >(async () => response());
  let clock = NOW;
  const provider = new MetNoWeatherProvider({
    fetch: fetchMock as unknown as typeof fetch,
    clock: () => clock,
  });
  return {
    provider,
    fetchMock,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

const ok =
  (headers: Record<string, string> = {}) =>
  () =>
    new Response(JSON.stringify(forecast()), {
      status: 200,
      headers: { "content-type": "application/json", ...headers },
    });

describe("MetNoWeatherProvider", () => {
  it("calls Locationforecast compact with a rounded point and an identifying User-Agent", async () => {
    const { provider, fetchMock } = setup(ok());
    const result = await provider.current(38.712345, -9.138765);
    expect(result).toEqual({ tempC: 14.2, condition: "cloudy" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=38.71&lon=-9.14",
    );
    expect(new Headers(init.headers).get("user-agent")).toBe(
      `${brand.name}/1.0 (+https://${brand.domains.primary}; ${brand.supportEmail})`,
    );
  });

  it("does not refetch in the same cell within 30 minutes", async () => {
    const { provider, fetchMock, advance } = setup(ok());
    await provider.current(38.712, -9.138);
    advance(29 * 60_000);
    await provider.current(38.714, -9.141); // same 2-decimal cell
    expect(fetchMock).toHaveBeenCalledTimes(1);
    advance(60_001);
    await provider.current(38.712, -9.138);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refetches for another cell", async () => {
    const { provider, fetchMock } = setup(ok());
    await provider.current(38.71, -9.14);
    await provider.current(41.9, 12.5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("honours an Expires header later than 30 minutes (MET terms)", async () => {
    const expires = new Date(NOW + 50 * 60_000).toUTCString();
    const { provider, fetchMock, advance } = setup(ok({ expires }));
    await provider.current(38.71, -9.14);
    advance(45 * 60_000);
    await provider.current(38.71, -9.14);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    advance(6 * 60_000);
    await provider.current(38.71, -9.14);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("picks the forecast step for the current time on a cached response", async () => {
    const expires = new Date(NOW + 60 * 60_000).toUTCString();
    const { provider, fetchMock, advance } = setup(ok({ expires }));
    await provider.current(38.71, -9.14);
    advance(40 * 60_000); // 13:00, still cached
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await provider.current(38.71, -9.14)).toEqual({
      tempC: 15,
      condition: "rain",
    });
  });

  it("throws on a non-200 response", async () => {
    const { provider } = setup(() => new Response("nope", { status: 503 }));
    await expect(provider.current(38.71, -9.14)).rejects.toThrow();
  });

  it("throws on a response without a usable time series", async () => {
    const { provider } = setup(
      () => new Response(JSON.stringify({ properties: {} }), { status: 200 }),
    );
    await expect(provider.current(38.71, -9.14)).rejects.toThrow();
  });
});

describe("conditionFromSymbol", () => {
  it("maps MET symbol codes to the condition enum", () => {
    expect(conditionFromSymbol("clearsky_day")).toBe("clear");
    expect(conditionFromSymbol("fair_night")).toBe("clear");
    expect(conditionFromSymbol("partlycloudy_polartwilight")).toBe("cloudy");
    expect(conditionFromSymbol("cloudy")).toBe("cloudy");
    expect(conditionFromSymbol("fog")).toBe("cloudy");
    expect(conditionFromSymbol("lightrainshowers_day")).toBe("rain");
    expect(conditionFromSymbol("heavyrain")).toBe("rain");
    expect(conditionFromSymbol("sleet")).toBe("rain");
    expect(conditionFromSymbol("lightsnowshowers_night")).toBe("snow");
    expect(conditionFromSymbol("heavysnow")).toBe("snow");
    expect(conditionFromSymbol("rainandthunder")).toBe("storm");
    expect(conditionFromSymbol("heavysnowshowersandthunder_day")).toBe("storm");
    expect(conditionFromSymbol("something_new")).toBe("unknown");
    expect(conditionFromSymbol(undefined)).toBe("unknown");
  });
});

describe("FakeWeatherProvider", () => {
  it("returns a fixed, configurable answer", async () => {
    expect(await new FakeWeatherProvider().current(1, 2)).toEqual({
      tempC: 18,
      condition: "clear",
    });
    expect(
      await new FakeWeatherProvider({ tempC: 4, condition: "rain" }).current(
        1,
        2,
      ),
    ).toEqual({ tempC: 4, condition: "rain" });
  });
});
