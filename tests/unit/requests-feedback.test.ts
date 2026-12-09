import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "@/server/auth/types";
import { requests, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { setFeedback } from "@/server/requests/feedback";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

describe("setFeedback (PGlite)", () => {
  let db: Db;
  let owner: Actor;
  let other: Actor;
  let otherId: string;
  let requestId: string;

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
        { clerkUserId: "fb_a", locale: "en" },
        { clerkUserId: "fb_b", locale: "en" },
      ])
      .returning();
    otherId = b!.id;
    owner = { kind: "user", userId: a!.id, locale: "en", inviteRedeemed: true };
    other = { kind: "user", userId: b!.id, locale: "en", inviteRedeemed: true };
    const [row] = await db
      .insert(requests)
      .values({
        userId: a!.id,
        kind: "check",
        cityCode: "rome",
        inputSummary: {},
        status: "completed",
        grantSource: "free",
      })
      .returning();
    requestId = row!.id;
  });

  const feedbackOf = async () =>
    (
      await db
        .select()
        .from(requests)
        .where(sql`id = ${requestId}`)
    )[0]!.feedback;

  it("lets the owner write the feedback, and change it", async () => {
    expect(await setFeedback(owner, requestId, "down", db)).toBe(true);
    expect(await feedbackOf()).toBe("down");
    expect(await setFeedback(owner, requestId, "up", db)).toBe(true);
    expect(await feedbackOf()).toBe("up");
  });

  it("refuses anyone but the owner and leaves the row untouched", async () => {
    expect(await setFeedback(other, requestId, "down", db)).toBe(false);
    expect(
      await setFeedback({ kind: "anon", anonId: otherId }, requestId, "up", db),
    ).toBe(false);
    expect(await feedbackOf()).toBeNull();
  });

  it("answers false for an unknown request and for one that did not complete", async () => {
    expect(
      await setFeedback(
        owner,
        "00000000-0000-4000-8000-000000000000",
        "up",
        db,
      ),
    ).toBe(false);
    await db.execute(
      sql`update requests set status = 'refunded' where id = ${requestId}`,
    );
    expect(await setFeedback(owner, requestId, "up", db)).toBe(false);
    expect(await feedbackOf()).toBeNull();
  });
});
