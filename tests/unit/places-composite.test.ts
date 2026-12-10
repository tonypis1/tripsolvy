import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { sql } from "drizzle-orm";
import { osmPlaces } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { CompositePlacesProvider } from "@/server/places/composite";
import { FakePlacesProvider } from "@/server/places/fake";
import { LocalPlacesProvider } from "@/server/places/local";
import { OverpassPlacesProvider } from "@/server/places/overpass";
import { refreshCity } from "@/server/places/refresh";
import { upsertPlaces, type StoredPlace } from "@/server/places/store";
import type { PlaceCandidate, SearchNearbyArgs } from "@/server/places/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

// Lisbon centre (LAUNCH_CITIES.lisbon). Wednesday 2026-12-09 12:00 in Lisbon (UTC+0).
const LISBON = { lat: 38.7223, lng: -9.1393 };
const NOW = new Date("2026-12-09T12:00:00Z");
const T1 = new Date("2026-12-09T03:30:00Z");

const args = (overrides: Partial<SearchNearbyArgs> = {}): SearchNearbyArgs => ({
  ...LISBON,
  radiusM: 1000,
  intent: "surprise",
  now: NOW,
  timeZone: "Europe/Lisbon",
  ...overrides,
});

/** A point `northM` / `eastM` metres from the Lisbon centre. */
function offset(northM: number, eastM: number) {
  const lat = LISBON.lat + northM / 111_320;
  const lng =
    LISBON.lng + eastM / (111_320 * Math.cos((LISBON.lat * Math.PI) / 180));
  return { lat, lng };
}

const stored = (
  id: number,
  northM: number,
  eastM: number,
  tags: Record<string, string>,
  city: StoredPlace["city"] = "lisbon",
): StoredPlace => ({
  id: `osm:node:${id}`,
  city,
  name: `Place ${id}`,
  tags,
  ...offset(northM, eastM),
});

const byId = (a: PlaceCandidate, b: PlaceCandidate) => a.id.localeCompare(b.id);

describe("local and composite places providers", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${osmPlaces}`);
  });

  const local = () => new LocalPlacesProvider({ getDb: async () => db });

  it("returns only places inside the radius, with the adapter's intent and hours rules", async () => {
    const open = { opening_hours: "Mo-Su 08:00-20:00" };
    await upsertPlaces(
      db,
      [
        stored(1, 300, 0, { amenity: "restaurant", cuisine: "thai", ...open }),
        // Inside the bounding box but outside the circle (≈ 1.13 km).
        stored(2, 800, 800, { amenity: "cafe", ...open }),
        stored(3, 1500, 0, { amenity: "bar", ...open }),
        // Hours not understood: dropped, like the Overpass adapter does.
        stored(4, 100, 100, { amenity: "pub", opening_hours: "Mo-Su 17:30+" }),
        // No hours: dropped unless outdoor.
        stored(5, -200, 0, { tourism: "museum" }),
        stored(6, 0, -200, { tourism: "viewpoint" }),
        // Closed now.
        stored(7, 0, 200, {
          amenity: "bar",
          opening_hours: "Mo-Su 18:00-23:00",
        }),
        // Same spot, another city's rows: never read for a Lisbon search.
        stored(8, 0, 0, { amenity: "cafe", ...open }, "rome"),
      ],
      T1,
    );
    const { candidates } = await local().searchNearby(args());
    expect(candidates.sort(byId)).toEqual([
      {
        id: "osm:node:1",
        name: "Place 1",
        ...offset(300, 0),
        types: ["restaurant"],
        cuisine: "thai",
        minutesUntilClose: 480,
      },
      {
        id: "osm:node:6",
        name: "Place 6",
        ...offset(0, -200),
        types: ["viewpoint"],
        cuisine: null,
        minutesUntilClose: null,
      },
    ]);
    const see = await local().searchNearby(args({ intent: "see" }));
    expect(see.candidates.map((c) => c.id)).toEqual(["osm:node:6"]);
  });

  it("gives the same candidates as the Overpass adapter for the same OSM data", async () => {
    const elements = [
      {
        type: "node",
        id: 11,
        ...{ lat: offset(100, 100).lat, lon: offset(100, 100).lng },
        tags: {
          name: "Tasca",
          amenity: "restaurant",
          cuisine: "portuguese",
          opening_hours: "Mo-Su 12:00-23:00",
        },
      },
      {
        type: "way",
        id: 12,
        center: { lat: offset(-300, 50).lat, lon: offset(-300, 50).lng },
        tags: { name: "Jardim", leisure: "garden" },
      },
      {
        type: "node",
        id: 13,
        ...{ lat: offset(50, -50).lat, lon: offset(50, -50).lng },
        tags: { name: "Galeria", tourism: "gallery" },
      },
      {
        type: "relation",
        id: 14,
        center: { lat: offset(200, 200).lat, lon: offset(200, 200).lng },
        tags: {
          name: "Museu",
          tourism: "museum",
          opening_hours: "Tu-Su 10:00-18:00",
        },
      },
    ];
    const respond = async () =>
      new Response(JSON.stringify({ elements }), { status: 200 });
    await refreshCity("lisbon", {
      db,
      urls: ["https://a.example/api/interpreter"],
      fetch: vi.fn(respond) as unknown as typeof fetch,
      now: () => T1,
    });
    const overpass = new OverpassPlacesProvider({
      url: "https://a.example/api/interpreter",
      fetch: vi.fn(respond) as unknown as typeof fetch,
    });
    for (const intent of ["eat", "see", "surprise"] as const) {
      const fromLocal = await local().searchNearby(args({ intent }));
      const fromOverpass = await overpass.searchNearby(args({ intent }));
      expect(fromLocal.candidates.sort(byId)).toEqual(
        fromOverpass.candidates.sort(byId),
      );
    }
  });

  it("sends a Lisbon point to the local copy and a point in Bologna to Overpass", async () => {
    await upsertPlaces(db, [stored(1, 100, 0, { tourism: "viewpoint" })], T1);
    const live = new FakePlacesProvider();
    const composite = new CompositePlacesProvider({ local: local(), live });

    const lisbon = await composite.searchNearby(args());
    expect(lisbon.candidates.map((c) => c.id)).toEqual(["osm:node:1"]);
    expect(live.calls).toHaveLength(0);

    const bologna = args({
      lat: 44.4949,
      lng: 11.3426,
      timeZone: "Europe/Rome",
    });
    const result = await composite.searchNearby(bologna);
    expect(live.calls).toEqual([bologna]);
    expect(result.candidates.length).toBeGreaterThan(0);
  });

  it("asks Overpass when the search circle leaves the stored area of a launch city", async () => {
    await upsertPlaces(db, [stored(1, 100, 0, { tourism: "viewpoint" })], T1);
    const live = new FakePlacesProvider();
    const composite = new CompositePlacesProvider({ local: local(), live });
    // About 8 km north of the Lisbon centre: inside the 50 km city zone, outside the 6 km copy.
    const outskirts = args({ lat: 38.7973, lng: -9.1393 });
    await composite.searchNearby(outskirts);
    expect(live.calls).toEqual([outskirts]);
  });

  it("falls back to Overpass for a launch city with no rows yet", async () => {
    const live = new FakePlacesProvider();
    const composite = new CompositePlacesProvider({ local: local(), live });
    const rome = args({ lat: 41.9028, lng: 12.4964, timeZone: "Europe/Rome" });
    await composite.searchNearby(rome);
    expect(live.calls).toEqual([rome]);
  });

  it("falls back to Overpass with a warning when the local copy fails (e.g. table missing)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const broken = (error: Error) => ({
        hasCity: async () => {
          throw error;
        },
        searchNearby: async () => {
          throw error;
        },
      });
      const missing = Object.assign(
        new Error('relation "osm_places" does not exist'),
        { code: "42P01" },
      );
      const live = new FakePlacesProvider();
      const composite = new CompositePlacesProvider({
        local: broken(missing),
        live,
      });
      const result = await composite.searchNearby(args());
      expect(live.calls).toEqual([args()]);
      expect(result.candidates.length).toBeGreaterThan(0);
      const logged = JSON.stringify(warn.mock.calls);
      expect(logged).toContain("42P01");
      expect(logged).not.toContain("osm_places");

      // A failure while reading the rows (after the city check) also falls back.
      const flaky = new CompositePlacesProvider({
        local: {
          hasCity: async () => true,
          searchNearby: broken(missing).searchNearby,
        },
        live,
      });
      await flaky.searchNearby(args());
      expect(live.calls).toHaveLength(2);
    } finally {
      warn.mockRestore();
    }
  });
});
