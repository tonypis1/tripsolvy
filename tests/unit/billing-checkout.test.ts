import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createCheckout, type CheckoutDeps } from "@/server/billing/checkout";
import { FakeStripeGateway } from "@/server/billing/stripe";
import { entitlements, purchases, users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const NOW = new Date("2026-12-10T12:00:00Z");

describe("createCheckout (PGlite)", () => {
  let db: Db;
  let userId: string;
  let stripe: FakeStripeGateway;
  let deps: CheckoutDeps;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(sql`truncate ${users} cascade`);
    const [user] = await db
      .insert(users)
      .values({ clerkUserId: "billing_checkout", locale: "it" })
      .returning();
    userId = user!.id;
    stripe = new FakeStripeGateway();
    deps = {
      db,
      stripe,
      now: () => NOW,
      siteUrl: "https://example.test",
      copy: { waiver: "I waive", submit: "beta — no real charge" },
    };
  });

  it("opens a test-mode Checkout Session with the user, product and locale", async () => {
    const result = await createCheckout(userId, "check_pack", "it", deps);
    expect(result).toEqual({ url: expect.stringContaining("https://") });
    const [call] = stripe.sessions;
    expect(call).toMatchObject({
      mode: "payment",
      lookupKey: "check_pack_299",
      userId,
      product: "check_pack",
      locale: "it",
      successUrl:
        "https://example.test/it/app/pass?checkout=success&product=check_pack&session_id={CHECKOUT_SESSION_ID}",
      cancelUrl: "https://example.test/it/app/pass?checkout=canceled",
      waiverText: "I waive",
    });
    const [purchase] = await db.select().from(purchases);
    expect(purchase).toMatchObject({
      status: "pending",
      product: "check_pack",
      amountEur: "2.99",
      livemode: false,
      slot: 1,
      stripeSessionId: call!.id,
    });
  });

  it("uses subscription mode for the Annual", async () => {
    await createCheckout(userId, "annual", "en", deps);
    expect(stripe.sessions[0]).toMatchObject({
      mode: "subscription",
      lookupKey: "annual_3900",
    });
  });

  it("refuses a 4th purchase with limit_reached", async () => {
    for (let i = 0; i < 3; i += 1) {
      expect(await createCheckout(userId, "check_pack", "it", deps)).toEqual({
        url: expect.any(String),
      });
    }
    expect(await createCheckout(userId, "check_pack", "it", deps)).toEqual({
      error: "limit_reached",
    });
    expect(stripe.sessions).toHaveLength(3);
  });

  it("does not count failed checkouts toward the limit", async () => {
    await createCheckout(userId, "check_pack", "it", deps);
    await db.execute(sql`update purchases set status = 'failed'`);
    for (let i = 0; i < 3; i += 1) {
      expect(await createCheckout(userId, "check_pack", "it", deps)).toEqual({
        url: expect.any(String),
      });
    }
  });

  it("lets only 3 of many concurrent checkouts through", async () => {
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        createCheckout(userId, "check_pack", "it", deps),
      ),
    );
    expect(results.filter((r) => "url" in r)).toHaveLength(3);
    expect(results.filter((r) => "error" in r)).toHaveLength(3);
  });

  it("refuses a second Trip Pass while one is unused, or still being paid", async () => {
    await createCheckout(userId, "trip_pass", "it", deps);
    // The first checkout is still pending.
    expect(await createCheckout(userId, "trip_pass", "it", deps)).toEqual({
      error: "pass_active",
    });
    await db.execute(sql`update purchases set status = 'paid'`);
    await db.insert(entitlements).values({
      userId,
      kind: "trip_pass",
      startsAt: NOW,
      livemode: false,
    });
    expect(await createCheckout(userId, "trip_pass", "it", deps)).toEqual({
      error: "pass_active",
    });
    // A Check Pack is still fine.
    expect(await createCheckout(userId, "check_pack", "it", deps)).toEqual({
      url: expect.any(String),
    });
  });

  it("allows a new Trip Pass once the old one expired or was revoked", async () => {
    await db.insert(entitlements).values([
      {
        userId,
        kind: "trip_pass",
        startsAt: new Date("2026-11-01T00:00:00Z"),
        activatedAt: new Date("2026-11-01T00:00:00Z"),
        expiresAt: new Date("2026-11-04T00:00:00Z"),
        cityCode: "rome",
        livemode: false,
      },
      {
        userId,
        kind: "trip_pass",
        startsAt: NOW,
        revokedAt: NOW,
        livemode: false,
      },
    ]);
    expect(await createCheckout(userId, "trip_pass", "it", deps)).toEqual({
      url: expect.any(String),
    });
  });

  it("marks the purchase failed and frees the slot when Stripe fails", async () => {
    stripe.failNext = true;
    await expect(
      createCheckout(userId, "check_pack", "it", deps),
    ).rejects.toThrow();
    const [purchase] = await db.select().from(purchases);
    expect(purchase!.status).toBe("failed");
  });
});
