import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { requests, sharedVerdicts, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { createShare, deleteShare, loadShare } from "@/server/share/service";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const STORED_RESULT = {
  requestId: "ignored",
  verdict: "red",
  confidence: "medium",
  beta: false,
  items: [
    { name: "Carbonara", askedEur: 24, rangeEur: [12, 16], fromDataset: true },
    { name: "Acqua", askedEur: 6, rangeEur: [2, 3], fromDataset: false },
  ],
  hiddenCosts: ["Coperto 3 €"],
  instead: "Chiedi il menu del giorno.",
  scams: ["Pane portato senza chiederlo"],
  savedEur: 11,
  city: "rome",
  photoType: "menu",
  suspiciousText: false,
};

describe("share service (PGlite)", () => {
  let db: Db;
  let ownerId: string;
  let otherId: string;
  const deps = () => ({ db, now: () => new Date("2026-12-10T12:00:00Z") });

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
        { clerkUserId: "share_a", locale: "it" },
        { clerkUserId: "share_b", locale: "en" },
      ])
      .returning();
    ownerId = a!.id;
    otherId = b!.id;
  });

  async function check(
    userId: string,
    extra: Partial<typeof requests.$inferInsert> = {},
  ) {
    const [row] = await db
      .insert(requests)
      .values({
        userId,
        kind: "check",
        cityCode: "rome",
        inputSummary: { locale: "it", mediaType: "image/jpeg" },
        result: STORED_RESULT,
        status: "completed",
        grantSource: "free",
        ...extra,
      })
      .returning();
    return row!.id;
  }

  it("copies only the public part of the verdict (no prices asked, no photo)", async () => {
    const requestId = await check(ownerId);
    const shared = await createShare({ userId: ownerId }, requestId, deps());
    expect(shared).not.toBeNull();
    const payload = await loadShare(shared!.id, deps());
    expect(payload).toEqual({
      verdict: "red",
      confidence: "medium",
      city: "rome",
      items: [
        { name: "Carbonara", rangeEur: [12, 16] },
        { name: "Acqua", rangeEur: [2, 3] },
      ],
      hiddenCosts: ["Coperto 3 €"],
      instead: "Chiedi il menu del giorno.",
      scams: ["Pane portato senza chiederlo"],
      locale: "it",
    });
    const text = JSON.stringify(payload);
    for (const key of [
      "askedEur",
      "savedEur",
      "photo",
      "photoType",
      "suspiciousText",
      "requestId",
      "userId",
    ]) {
      expect(text).not.toContain(key);
    }
  });

  it("shares a request once: a second share returns the same id", async () => {
    const requestId = await check(ownerId);
    const first = await createShare({ userId: ownerId }, requestId, deps());
    const second = await createShare({ userId: ownerId }, requestId, deps());
    expect(second!.id).toBe(first!.id);
    expect(await db.select().from(sharedVerdicts)).toHaveLength(1);
  });

  it("refuses someone else's request, a Now request and an unfinished one", async () => {
    const theirs = await check(otherId);
    expect(await createShare({ userId: ownerId }, theirs, deps())).toBeNull();
    const now = await check(ownerId, { kind: "now", result: { options: [] } });
    expect(await createShare({ userId: ownerId }, now, deps())).toBeNull();
    const reserved = await check(ownerId, { status: "reserved", result: null });
    expect(await createShare({ userId: ownerId }, reserved, deps())).toBeNull();
    expect(
      await createShare({ userId: ownerId }, "not-a-uuid", deps()),
    ).toBeNull();
  });

  it("is gone (404) after the owner deletes it, and can be shared again", async () => {
    const requestId = await check(ownerId);
    const shared = await createShare({ userId: ownerId }, requestId, deps());
    // Only the owner can delete it.
    expect(await deleteShare({ userId: otherId }, shared!.id, deps())).toBe(
      false,
    );
    expect(await deleteShare({ userId: ownerId }, shared!.id, deps())).toBe(
      true,
    );
    expect(await loadShare(shared!.id, deps())).toBeNull();
    const again = await createShare({ userId: ownerId }, requestId, deps());
    expect(again!.id).not.toBe(shared!.id);
  });

  it("disappears with its request (history delete)", async () => {
    const requestId = await check(ownerId);
    const shared = await createShare({ userId: ownerId }, requestId, deps());
    await db.execute(sql`delete from requests where id = ${requestId}::uuid`);
    expect(await loadShare(shared!.id, deps())).toBeNull();
  });

  it("returns null for an unknown or malformed id", async () => {
    expect(
      await loadShare("00000000-0000-4000-8000-000000000000", deps()),
    ).toBeNull();
    expect(await loadShare("nope", deps())).toBeNull();
  });
});
