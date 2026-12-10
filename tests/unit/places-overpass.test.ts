import { describe, expect, it, vi } from "vitest";
import { brand } from "@/config/brand";
import { FAKE_PLACES, FakePlacesProvider } from "@/server/places/fake";
import { OverpassPlacesProvider } from "@/server/places/overpass";

const URL_ = "https://overpass.example/api/interpreter";
// Wednesday 2026-12-09 12:00 in Lisbon (UTC+0).
const NOW = new Date("2026-12-09T12:00:00Z");
const ARGS = {
  lat: 38.7106,
  lng: -9.1366,
  radiusM: 1200,
  intent: "see" as const,
  now: NOW,
  timeZone: "Europe/Lisbon",
};

const FIXTURE = {
  elements: [
    {
      type: "node",
      id: 101,
      lat: 38.711,
      lon: -9.137,
      tags: {
        name: "Museu Exemplo",
        tourism: "museum",
        opening_hours: "Tu-Su 10:00-18:00",
      },
    },
    {
      type: "way",
      id: 202,
      center: { lat: 38.712, lon: -9.135 },
      tags: { name: "Miradouro Exemplo", tourism: "viewpoint" },
    },
    {
      type: "node",
      id: 303,
      lat: 38.709,
      lon: -9.138,
      tags: { name: "Galeria Sem Horário", tourism: "gallery" },
    },
    {
      type: "relation",
      id: 404,
      center: { lat: 38.713, lon: -9.139 },
      tags: {
        name: "Jardim Exemplo",
        leisure: "garden",
        opening_hours: "Mo-Su 07:00-20:00",
      },
    },
    {
      type: "node",
      id: 505,
      lat: 38.71,
      lon: -9.136,
      tags: {
        name: "Castelo Fechado",
        historic: "castle",
        opening_hours: "Mo-Fr 18:00-20:00",
      },
    },
    {
      type: "node",
      id: 606,
      lat: 38.71,
      lon: -9.136,
      tags: {
        name: "Monumento Estranho",
        historic: "monument",
        opening_hours: "sunrise-sunset",
      },
    },
    {
      type: "node",
      id: 707,
      lat: 38.711,
      lon: -9.136,
      tags: { name: "Parque 24h", leisure: "park", opening_hours: "24/7" },
    },
  ],
};

function okResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function setup(response: () => Response = () => okResponse(FIXTURE)) {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >(async () => response());
  let clock = NOW.getTime();
  const provider = new OverpassPlacesProvider({
    url: URL_,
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

function sentQuery(
  fetchMock: ReturnType<typeof setup>["fetchMock"],
  call = 0,
): string {
  const init = fetchMock.mock.calls[call]?.[1] as RequestInit;
  return new URLSearchParams(String(init.body)).get("data") ?? "";
}

describe("OverpassPlacesProvider", () => {
  it("sends one POST with the radius, the coordinates and the intent's tags", async () => {
    const { provider, fetchMock } = setup();
    await provider.searchNearby(ARGS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(URL_);
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("user-agent")).toBe(
      `${brand.name}/1.0 (+https://${brand.domains.primary}; ${brand.supportEmail})`,
    );
    const query = sentQuery(fetchMock);
    expect(query).toContain("[out:json][timeout:10]");
    expect(query).toContain("around:1200,38.711,-9.137");
    expect(query).toContain('["name"]');
    for (const tag of [
      "museum",
      "gallery",
      "attraction",
      "viewpoint",
      "monument",
      "castle",
      "ruins",
      "park",
      "garden",
    ]) {
      expect(query).toContain(tag);
    }
    expect(query).not.toContain("restaurant");
    expect(query).toContain("out center tags");
  });

  it("asks for the food tags for eat and the drink tags for drink", async () => {
    const { provider, fetchMock } = setup(() => okResponse({ elements: [] }));
    await provider.searchNearby({ ...ARGS, intent: "eat" });
    const eat = sentQuery(fetchMock, 0);
    for (const tag of ["restaurant", "fast_food", "cafe"]) {
      expect(eat).toContain(tag);
    }
    expect(eat).not.toContain("museum");
    await provider.searchNearby({ ...ARGS, intent: "drink" });
    const drink = sentQuery(fetchMock, 1);
    for (const tag of ["bar", "pub", "cafe", "biergarten", "ice_cream"]) {
      expect(drink).toContain(tag);
    }
    expect(drink).not.toContain("restaurant");
    await provider.searchNearby({ ...ARGS, intent: "surprise" });
    const surprise = sentQuery(fetchMock, 2);
    for (const tag of ["restaurant", "pub", "museum", "garden"]) {
      expect(surprise).toContain(tag);
    }
  });

  it("maps the fixture to candidates and drops places it cannot trust", async () => {
    const { provider } = setup();
    const { candidates } = await provider.searchNearby(ARGS);
    expect(candidates).toEqual([
      {
        id: "osm:node:101",
        name: "Museu Exemplo",
        lat: 38.711,
        lng: -9.137,
        types: ["museum"],
        cuisine: null,
        minutesUntilClose: 360,
      },
      {
        id: "osm:way:202",
        name: "Miradouro Exemplo",
        lat: 38.712,
        lng: -9.135,
        types: ["viewpoint"],
        cuisine: null,
        minutesUntilClose: null,
      },
      {
        id: "osm:relation:404",
        name: "Jardim Exemplo",
        lat: 38.713,
        lng: -9.139,
        types: ["garden"],
        cuisine: null,
        minutesUntilClose: 480,
      },
      {
        id: "osm:node:707",
        name: "Parque 24h",
        lat: 38.711,
        lng: -9.136,
        types: ["park"],
        cuisine: null,
        minutesUntilClose: null,
      },
    ]);
  });

  it("keeps the cuisine of food places", async () => {
    const { provider } = setup(() =>
      okResponse({
        elements: [
          {
            type: "node",
            id: 1,
            lat: 38.71,
            lon: -9.13,
            tags: {
              name: "Tasca",
              amenity: "restaurant",
              cuisine: "portuguese",
              opening_hours: "Mo-Su 12:00-23:00",
            },
          },
        ],
      }),
    );
    const { candidates } = await provider.searchNearby({
      ...ARGS,
      intent: "eat",
    });
    expect(candidates[0]).toMatchObject({
      types: ["restaurant"],
      cuisine: "portuguese",
      minutesUntilClose: 660,
    });
  });

  it("does not refetch in the same cell within 15 minutes, and computes hours each time", async () => {
    const { provider, fetchMock, advance } = setup();
    await provider.searchNearby(ARGS);
    advance(14 * 60_000);
    const second = await provider.searchNearby({
      ...ARGS,
      lat: 38.7108, // same 3-decimal cell
      now: new Date(NOW.getTime() + 14 * 60_000),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(second.candidates[0]?.minutesUntilClose).toBe(346);
  });

  it("refetches after 15 minutes, in another cell, radius or intent", async () => {
    const { provider, fetchMock, advance } = setup();
    await provider.searchNearby(ARGS);
    await provider.searchNearby({ ...ARGS, lat: 38.72 });
    await provider.searchNearby({ ...ARGS, radiusM: 600 });
    await provider.searchNearby({ ...ARGS, intent: "eat" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    advance(15 * 60_000 + 1);
    await provider.searchNearby(ARGS);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("throws on a non-200 response and does not cache it", async () => {
    const { provider, fetchMock } = setup(
      () => new Response("busy", { status: 429 }),
    );
    await expect(provider.searchNearby(ARGS)).rejects.toThrow();
    await expect(provider.searchNearby(ARGS)).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("passes an abort signal and throws when the request fails", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      expect(init.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException("timed out", "TimeoutError");
    });
    const provider = new OverpassPlacesProvider({
      url: URL_,
      fetch: fetchMock as unknown as typeof fetch,
    });
    await expect(provider.searchNearby(ARGS)).rejects.toThrow();
  });
});

describe("FakePlacesProvider", () => {
  it("returns deterministic places around the point for each intent", async () => {
    const fake = new FakePlacesProvider();
    const eat = await fake.searchNearby({ ...ARGS, intent: "eat" });
    const again = await fake.searchNearby({ ...ARGS, intent: "eat" });
    expect(eat).toEqual(again);
    expect(eat.candidates.length).toBeGreaterThanOrEqual(3);
    for (const place of eat.candidates) {
      expect(place.id).toMatch(/^osm:(node|way|relation):\d+$/);
      expect(Math.abs(place.lat - ARGS.lat)).toBeLessThan(0.02);
    }
    const see = await fake.searchNearby({ ...ARGS, intent: "see" });
    expect(see.candidates.some((p) => p.minutesUntilClose === null)).toBe(true);
    const surprise = await fake.searchNearby({ ...ARGS, intent: "surprise" });
    expect(surprise.candidates.length).toBeGreaterThan(see.candidates.length);
    expect(fake.calls).toHaveLength(4);
  });

  it("includes a place closing soon and respects the radius", async () => {
    const fake = new FakePlacesProvider();
    const all = await fake.searchNearby({
      ...ARGS,
      intent: "surprise",
      radiusM: 5000,
    });
    expect(all.candidates).toHaveLength(FAKE_PLACES.length);
    expect(all.candidates.some((p) => (p.minutesUntilClose ?? 999) < 45)).toBe(
      true,
    );
    const near = await fake.searchNearby({
      ...ARGS,
      intent: "surprise",
      radiusM: 300,
    });
    expect(near.candidates.length).toBeLessThan(all.candidates.length);
    expect(near.candidates.length).toBeGreaterThan(0);
  });
});
