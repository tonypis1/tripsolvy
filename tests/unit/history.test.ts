import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { photos, requests, trips, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { savingsTotals } from "@/server/history/savings";
import {
  deleteAllHistory,
  deleteHistoryItem,
  listHistory,
  loadSavings,
} from "@/server/history/service";
import { MemoryPhotoStore } from "@/server/photos/memory";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

describe("savingsTotals", () => {
  it("counts 10 minutes per Go and sums the Check savings", () => {
    const go = new Date("2026-12-10T10:00:00Z");
    expect(
      savingsTotals([
        { kind: "now", goAt: go, savedEur: null },
        { kind: "now", goAt: go, savedEur: null },
        { kind: "now", goAt: go, savedEur: null },
        { kind: "now", goAt: null, savedEur: null },
        { kind: "check", goAt: null, savedEur: 6 },
        { kind: "check", goAt: null, savedEur: 0 },
      ]),
    ).toEqual({ minutes: 30, euros: 6 });
  });

  it("is zero for no rows and keeps euro cents exact", () => {
    expect(savingsTotals([])).toEqual({ minutes: 0, euros: 0 });
    expect(
      savingsTotals([
        { kind: "check", goAt: null, savedEur: 0.1 },
        { kind: "check", goAt: null, savedEur: 0.2 },
      ]),
    ).toEqual({ minutes: 0, euros: 0.3 });
  });
});

describe("history service (PGlite)", () => {
  let db: Db;
  let ownerId: string;
  let otherId: string;
  let store: MemoryPhotoStore;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users} cascade`);
    const [a, b] = await db
      .insert(users)
      .values([
        { clerkUserId: "hist_a", locale: "it" },
        { clerkUserId: "hist_b", locale: "en" },
      ])
      .returning();
    ownerId = a!.id;
    otherId = b!.id;
    store = new MemoryPhotoStore();
  });

  async function trip(userId: string, city: "rome" | "paris", at: string) {
    const [row] = await db
      .insert(trips)
      .values({ userId, cityCode: city, startedAt: new Date(at) })
      .returning();
    return row!.id;
  }

  async function check(
    userId: string,
    tripId: string,
    at: string,
    savedEur: number,
    status: "completed" | "refused" | "reserved" = "completed",
  ) {
    const [row] = await db
      .insert(requests)
      .values({
        userId,
        tripId,
        kind: "check",
        cityCode: "rome",
        inputSummary: {},
        result: {
          verdict: savedEur > 0 ? "red" : "green",
          confidence: "high",
          savedEur,
          items: [],
        },
        status,
        grantSource: status === "refused" ? null : "free",
        createdAt: new Date(at),
      })
      .returning();
    return row!.id;
  }

  async function now(userId: string, tripId: string, at: string, go: boolean) {
    const [row] = await db
      .insert(requests)
      .values({
        userId,
        tripId,
        kind: "now",
        cityCode: "paris",
        inputSummary: { intent: "eat" },
        result: {
          primary: { placeId: "osm:node:1", name: "Chez A", reason: "Close" },
          planB: { placeId: "osm:node:2", name: "Chez B", reason: "Quiet" },
          spins: [],
          optionIds: ["osm:node:1", "osm:node:2"],
          ...(go ? { goPlaceId: "osm:node:2" } : {}),
        },
        status: "completed",
        grantSource: "free",
        goAt: go ? new Date(at) : null,
        createdAt: new Date(at),
      })
      .returning();
    return row!.id;
  }

  it("lists completed requests newest first, grouped by trip", async () => {
    const rome = await trip(ownerId, "rome", "2026-12-01T09:00:00Z");
    const paris = await trip(ownerId, "paris", "2026-12-05T09:00:00Z");
    await check(ownerId, rome, "2026-12-01T10:00:00Z", 6);
    await check(ownerId, rome, "2026-12-01T11:00:00Z", 0);
    await check(ownerId, rome, "2026-12-01T12:00:00Z", 3, "refused");
    await now(ownerId, paris, "2026-12-05T10:00:00Z", true);
    const theirs = await trip(otherId, "rome", "2026-12-02T09:00:00Z");
    await check(otherId, theirs, "2026-12-02T10:00:00Z", 9);

    const groups = await listHistory({ userId: ownerId }, { db });
    expect(groups.map((g) => g.city)).toEqual(["paris", "rome"]);
    expect(groups[1]!.items.map((i) => i.createdAt.toISOString())).toEqual([
      "2026-12-01T11:00:00.000Z",
      "2026-12-01T10:00:00.000Z",
    ]);
    // The place the traveller chose with Go, not the first proposal.
    expect(groups[0]!.items[0]).toMatchObject({
      kind: "now",
      name: "Chez B",
      went: true,
    });
  });

  it("refuses to delete an item another actor owns", async () => {
    const rome = await trip(otherId, "rome", "2026-12-01T09:00:00Z");
    const id = await check(otherId, rome, "2026-12-01T10:00:00Z", 6);
    expect(
      await deleteHistoryItem({ userId: ownerId }, id, { db, photos: store }),
    ).toBe(false);
    expect(
      await deleteHistoryItem({ anonId: ownerId }, id, { db, photos: store }),
    ).toBe(false);
    expect(await db.select().from(requests)).toHaveLength(1);
  });

  it("deletes an item together with its photo row and stored photo", async () => {
    const rome = await trip(ownerId, "rome", "2026-12-01T09:00:00Z");
    const id = await check(ownerId, rome, "2026-12-01T10:00:00Z", 6);
    await db
      .insert(photos)
      .values({ requestId: id, storageKey: `check/${id}-x.jpg` });

    expect(
      await deleteHistoryItem({ userId: ownerId }, id, { db, photos: store }),
    ).toBe(true);
    expect(await db.select().from(requests)).toHaveLength(0);
    expect(await db.select().from(photos)).toHaveLength(0);
    expect(store.deleted).toEqual([`check/${id}-x.jpg`]);
  });

  it("never deletes a request that is still in flight", async () => {
    const rome = await trip(ownerId, "rome", "2026-12-01T09:00:00Z");
    const id = await check(
      ownerId,
      rome,
      "2026-12-01T10:00:00Z",
      0,
      "reserved",
    );
    expect(
      await deleteHistoryItem({ userId: ownerId }, id, { db, photos: store }),
    ).toBe(false);
    expect(
      await deleteAllHistory({ userId: ownerId }, { db, photos: store }),
    ).toBe(0);
    expect(await db.select().from(requests)).toHaveLength(1);
  });

  it("deletes all of one owner's history and nobody else's", async () => {
    const rome = await trip(ownerId, "rome", "2026-12-01T09:00:00Z");
    await check(ownerId, rome, "2026-12-01T10:00:00Z", 6);
    await check(ownerId, rome, "2026-12-01T11:00:00Z", 0, "refused");
    const theirs = await trip(otherId, "rome", "2026-12-01T09:00:00Z");
    await check(otherId, theirs, "2026-12-01T10:00:00Z", 2);

    expect(
      await deleteAllHistory({ userId: ownerId }, { db, photos: store }),
    ).toBe(2);
    expect(await listHistory({ userId: ownerId }, { db })).toEqual([]);
    expect(await listHistory({ userId: otherId }, { db })).toHaveLength(1);
  });

  it("loads the savings totals of completed requests only", async () => {
    const rome = await trip(ownerId, "rome", "2026-12-01T09:00:00Z");
    const paris = await trip(ownerId, "paris", "2026-12-05T09:00:00Z");
    await check(ownerId, rome, "2026-12-01T10:00:00Z", 6);
    await check(ownerId, rome, "2026-12-01T11:00:00Z", 4.5);
    await check(ownerId, rome, "2026-12-01T12:00:00Z", 9, "refused");
    await now(ownerId, paris, "2026-12-05T10:00:00Z", true);
    await now(ownerId, paris, "2026-12-05T11:00:00Z", false);

    expect(await loadSavings({ userId: ownerId }, { db })).toEqual({
      minutes: 10,
      euros: 10.5,
    });
  });
});
