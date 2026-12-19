import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { asc, sql } from "drizzle-orm";
import { osmPlaces } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  OVERPASS_FALLBACK_URLS,
  overpassEndpoints,
} from "@/server/places/overpass";
import { buildCityQuery, refreshCity } from "@/server/places/refresh";
import { upsertPlaces } from "@/server/places/store";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

// The cron route reads the database and the env through these modules.
const holder: { db?: Db } = {};
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/env/server", () => ({
  serverEnv: {
    CRON_SECRET: "s3cret-value",
    OVERPASS_URL: "https://overpass.example/api/interpreter",
  },
}));
vi.mock("@/server/db/client", () => ({ getDb: async () => holder.db }));

const A = "https://a.example/api/interpreter";
const B = "https://b.example/api/interpreter";

const FIXTURE = {
  elements: [
    {
      type: "node",
      id: 1,
      lat: 38.711,
      lon: -9.137,
      tags: {
        name: "Tasca Um",
        amenity: "restaurant",
        cuisine: "portuguese",
        opening_hours: "Mo-Su 12:00-23:00",
        phone: "+351 000",
        website: "https://example.org",
      },
    },
    {
      type: "way",
      id: 2,
      center: { lat: 38.712, lon: -9.135 },
      tags: { name: "Miradouro Dois", tourism: "viewpoint" },
    },
    {
      type: "node",
      id: 3,
      lat: 38.709,
      lon: -9.138,
      tags: { name: "Bar Três", amenity: "bar", opening_hours: "18:00-02:00" },
    },
    // No name or no coordinates: not stored.
    { type: "node", id: 4, lat: 38.71, lon: -9.13, tags: { amenity: "cafe" } },
    { type: "way", id: 5, tags: { name: "Sem Centro", amenity: "cafe" } },
  ],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

type FetchMock = ReturnType<typeof fetchReturning>;
function fetchReturning(...responses: (() => Response | Promise<Response>)[]) {
  let call = 0;
  return vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async () => {
      const next = responses[Math.min(call, responses.length - 1)];
      call += 1;
      return next!();
    },
  );
}

const T1 = new Date("2026-12-10T03:30:00.000Z");
const T2 = new Date("2026-12-15T03:30:00.000Z");

describe("places refresh", () => {
  let db: Db;

  beforeAll(async () => {
    db = await createTestDb();
    holder.db = db;
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${osmPlaces}`);
  });

  const rows = () => db.select().from(osmPlaces).orderBy(asc(osmPlaces.id));

  const refresh = (fetchMock: FetchMock, now = T1, urls = [A]) =>
    refreshCity("lisbon", {
      db,
      urls,
      fetch: fetchMock as unknown as typeof fetch,
      now: () => now,
    });

  it("asks Overpass for the whole city: 6 km, every intent's tags, a long timeout", () => {
    const query = buildCityQuery("lisbon");
    expect(query).toContain("[out:json][timeout:180]");
    expect(query).toContain("around:6000,38.7223,-9.1393");
    expect(query).toContain('["name"]');
    for (const tag of ["restaurant", "bar", "museum", "viewpoint", "garden"]) {
      expect(query).toContain(tag);
    }
    expect(query).toContain("out center tags");
  });

  it("upserts the elements with only the tags the app reads", async () => {
    const fetchMock = fetchReturning(() => json(FIXTURE));
    expect(await refresh(fetchMock)).toEqual({ upserted: 3, deleted: 0 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(A);
    expect(new URLSearchParams(String(init.body)).get("data")).toBe(
      buildCityQuery("lisbon"),
    );
    expect(await rows()).toEqual([
      {
        id: "osm:node:1",
        city: "lisbon",
        lat: 38.711,
        lng: -9.137,
        name: "Tasca Um",
        tags: {
          amenity: "restaurant",
          cuisine: "portuguese",
          opening_hours: "Mo-Su 12:00-23:00",
        },
        refreshedAt: T1,
      },
      {
        id: "osm:node:3",
        city: "lisbon",
        lat: 38.709,
        lng: -9.138,
        name: "Bar Três",
        tags: { amenity: "bar", opening_hours: "18:00-02:00" },
        refreshedAt: T1,
      },
      {
        id: "osm:way:2",
        city: "lisbon",
        lat: 38.712,
        lng: -9.135,
        name: "Miradouro Dois",
        tags: { tourism: "viewpoint" },
        refreshedAt: T1,
      },
    ]);
  });

  it("deletes a place that left OpenStreetMap on the next run", async () => {
    await refresh(fetchReturning(() => json(FIXTURE)));
    const without3 = {
      elements: FIXTURE.elements.filter((element) => element.id !== 3),
    };
    expect(
      await refresh(
        fetchReturning(() => json(without3)),
        T2,
      ),
    ).toEqual({
      upserted: 2,
      deleted: 1,
    });
    const after = await rows();
    expect(after.map((row) => row.id)).toEqual(["osm:node:1", "osm:way:2"]);
    expect(
      after.every((row) => row.refreshedAt.getTime() === T2.getTime()),
    ).toBe(true);
  });

  it("does not touch another city's rows", async () => {
    await upsertPlaces(
      db,
      [
        {
          id: "osm:node:99",
          city: "rome",
          lat: 41.9,
          lng: 12.5,
          name: "Roma",
          tags: {},
        },
      ],
      T1,
    );
    await refresh(
      fetchReturning(() => json(FIXTURE)),
      T2,
    );
    expect((await rows()).map((row) => row.id)).toContain("osm:node:99");
  });

  describe("a partial answer (below half the city's rows) is refused", () => {
    const storedLisbon = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `osm:node:${1000 + i}`,
        city: "lisbon" as const,
        lat: 38.72,
        lng: -9.14,
        name: `Stored ${i}`,
        tags: {},
      }));

    it("10 stored rows, an answer of 3 places: throws, nothing upserted or deleted", async () => {
      await upsertPlaces(db, storedLisbon(10), T1);
      const before = await rows();
      await expect(
        refresh(
          fetchReturning(() => json(FIXTURE)),
          T2,
        ),
      ).rejects.toThrow();
      expect(await rows()).toEqual(before);
    });

    it("6 stored rows, an answer of 3 places (exactly half): refreshed", async () => {
      await upsertPlaces(db, storedLisbon(6), T1);
      expect(
        await refresh(
          fetchReturning(() => json(FIXTURE)),
          T2,
        ),
      ).toEqual({ upserted: 3, deleted: 6 });
    });
  });

  describe("a failed fetch throws and leaves the rows untouched", () => {
    const failures: [string, () => Response | Promise<Response>][] = [
      ["a 502", () => new Response("Bad Gateway", { status: 502 })],
      [
        "an HTML error page with status 200",
        () =>
          new Response("<html><body>Error: runtime error</body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          }),
      ],
      ["zero elements", () => json({ elements: [] })],
      [
        "an Overpass runtime error (partial answer)",
        () =>
          json({
            elements: FIXTURE.elements.slice(0, 1),
            remark:
              'runtime error: Query timed out in "query" at line 3 after 181 seconds.',
          }),
      ],
      [
        "a timeout",
        () => {
          throw new DOMException("The operation timed out.", "TimeoutError");
        },
      ],
    ];

    for (const [label, failure] of failures) {
      it(label, async () => {
        await refresh(fetchReturning(() => json(FIXTURE)));
        const before = await rows();
        const fetchMock = fetchReturning(failure);
        await expect(refresh(fetchMock, T2, [A, B])).rejects.toThrow();
        // Every endpoint was tried before giving up.
        if (label !== "zero elements") {
          expect(fetchMock).toHaveBeenCalledTimes(2);
        }
        expect(await rows()).toEqual(before);
      });
    }
  });

  it("falls back to the next endpoint when the first answers 502 or HTML", async () => {
    const fetchMock = fetchReturning(
      () => new Response("Bad Gateway", { status: 502 }),
      () => new Response("<html></html>", { status: 200 }),
      () => json(FIXTURE),
    );
    const C = "https://c.example/api/interpreter";
    expect(await refresh(fetchMock, T1, [A, B, C])).toEqual({
      upserted: 3,
      deleted: 0,
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([A, B, C]);
  });

  it("lists the configured endpoint first, then the public ones, without duplicates", () => {
    expect(OVERPASS_FALLBACK_URLS).toEqual([
      "https://overpass-api.de/api/interpreter",
      "https://overpass.private.coffee/api/interpreter",
      "https://overpass.kumi.systems/api/interpreter",
    ]);
    expect(overpassEndpoints()).toEqual(OVERPASS_FALLBACK_URLS);
    expect(
      overpassEndpoints("https://overpass-api.de/api/interpreter"),
    ).toEqual(OVERPASS_FALLBACK_URLS);
    expect(overpassEndpoints("https://mine.example/api")).toEqual([
      "https://mine.example/api",
      ...OVERPASS_FALLBACK_URLS,
    ]);
  });

  describe("GET /api/cron/places-refresh", () => {
    const call = async (authorization?: string) => {
      const { GET } = await import("@/app/api/cron/places-refresh/route");
      const headers = new Headers();
      if (authorization !== undefined) {
        headers.set("authorization", authorization);
      }
      return GET(
        new Request("http://localhost/api/cron/places-refresh", { headers }),
      );
    };

    it("returns 401 without the cron secret and fetches nothing", async () => {
      const fetchMock = fetchReturning(() => json(FIXTURE));
      vi.stubGlobal("fetch", fetchMock);
      try {
        const response = await call("Bearer wrong");
        expect(response.status).toBe(401);
        expect(response.headers.get("Cache-Control")).toBe("no-store");
        expect((await call()).status).toBe(401);
        expect(fetchMock).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("refreshes the never-refreshed city first, then the stalest", async () => {
      const info = vi.spyOn(console, "info").mockImplementation(() => {});
      const fetchMock = fetchReturning(() => json(FIXTURE));
      vi.stubGlobal("fetch", fetchMock);
      try {
        // Recent enough not to be overdue: the empty city first, then the stalest.
        const old = new Date(Date.now() - 2 * 86_400_000);
        const older = new Date(Date.now() - 3 * 86_400_000);
        for (const [i, city] of (
          [
            "rome",
            "paris",
            "barcelona",
            "amsterdam",
            "strasbourg",
            "colmar",
          ] as const
        ).entries()) {
          await upsertPlaces(
            db,
            [
              {
                id: `osm:node:${900 + i}`,
                city,
                lat: 0,
                lng: 0,
                name: "x",
                tags: {},
              },
            ],
            city === "paris" ? older : old,
          );
        }
        const first = await call("Bearer s3cret-value");
        expect(first.status).toBe(200);
        expect(first.headers.get("Cache-Control")).toBe("no-store");
        expect(await first.json()).toEqual({
          city: "lisbon",
          upserted: 3,
          deleted: 0,
        });
        // The configured OVERPASS_URL is tried first.
        expect(fetchMock.mock.calls[0]?.[0]).toBe(
          "https://overpass.example/api/interpreter",
        );
        expect(
          new URLSearchParams(
            String((fetchMock.mock.calls[0]?.[1] as RequestInit).body),
          ).get("data"),
        ).toContain("around:6000,38.7223,-9.1393");

        const second = await call("Bearer s3cret-value");
        expect((await second.json()).city).toBe("paris");
        expect(JSON.stringify(info.mock.calls)).toContain("lisbon");
      } finally {
        vi.unstubAllGlobals();
        info.mockRestore();
      }
    });

    it("answers 500 with a scrubbed log when the refresh fails", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.stubGlobal(
        "fetch",
        fetchReturning(() => new Response("Bad Gateway", { status: 502 })),
      );
      try {
        const response = await call("Bearer s3cret-value");
        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: "refresh_failed" });
        const logged = JSON.stringify(error.mock.calls);
        expect(logged).toContain("[cron]");
        expect(logged).toContain("PlacesUnavailableError");
        expect(logged).not.toContain("Bad Gateway");
      } finally {
        vi.unstubAllGlobals();
        error.mockRestore();
      }
    });
  });
});
