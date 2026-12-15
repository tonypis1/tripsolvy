import { sql } from "drizzle-orm";
import Stripe from "stripe";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { handleStripeEvent, type WebhookDeps } from "@/server/billing/webhook";
import {
  entitlements,
  pendingRevocations,
  purchases,
  stripeEvents,
  users,
} from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import {
  closeTestDb,
  createTestDb,
  PGLITE_START_TIMEOUT_MS,
} from "../helpers/test-db";

const SECRET = "whsec_unit_test";
const NOW = new Date("2026-12-10T12:00:00Z");
const BETA_END = new Date("2027-03-31T00:00:00Z");

function signed(event: Record<string, unknown>) {
  const payload = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret: SECRET,
  });
  return { payload, signature };
}

let seq = 0;
function event(
  type: string,
  object: Record<string, unknown>,
  livemode = false,
) {
  seq += 1;
  return {
    id: `evt_test_${seq}`,
    object: "event",
    type,
    livemode,
    created: Math.floor(NOW.getTime() / 1000),
    api_version: "2026-11-18.endive",
    data: { object },
  };
}

function completed(
  sessionId: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: sessionId,
    object: "checkout.session",
    livemode: false,
    payment_status: "paid",
    payment_intent: `pi_${sessionId}`,
    subscription: null,
    customer: null,
    consent: { terms_of_service: "accepted" },
    metadata: {},
    ...extra,
  };
}

describe("handleStripeEvent (PGlite)", () => {
  let db: Db;
  let userId: string;
  let deps: WebhookDeps;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(
      sql`truncate ${users}, ${stripeEvents}, ${pendingRevocations} cascade`,
    );
    const [user] = await db
      .insert(users)
      .values({ clerkUserId: "billing_hook", locale: "it" })
      .returning();
    userId = user!.id;
    deps = {
      db,
      webhookSecret: SECRET,
      now: () => NOW,
      betaEndsAt: BETA_END,
    };
  });

  async function pending(
    sessionId: string,
    product: "trip_pass" | "check_pack" | "annual",
    slot = 1,
  ) {
    await db.insert(purchases).values({
      userId,
      slot,
      stripeSessionId: sessionId,
      product,
      amountEur: "4.99",
      status: "pending",
    });
  }

  const rows = () => db.select().from(entitlements);

  it("grants one entitlement when the same event arrives twice (Review Focus 4)", async () => {
    await pending("cs_1", "check_pack");
    const body = signed(event("checkout.session.completed", completed("cs_1")));
    expect(await handleStripeEvent(body.payload, body.signature, deps)).toEqual(
      { status: 200, handled: "fulfilled" },
    );
    expect(await handleStripeEvent(body.payload, body.signature, deps)).toEqual(
      { status: 200, handled: "duplicate" },
    );
    const granted = await rows();
    expect(granted).toHaveLength(1);
    expect(granted[0]).toMatchObject({
      kind: "check_pack",
      creditsCheck: 5,
      livemode: false,
      revokedAt: null,
      stripeRef: "pi_cs_1",
      expiresAt: null,
    });
    const [purchase] = await db.select().from(purchases);
    expect(purchase).toMatchObject({ status: "paid" });
    expect(purchase!.waiverAcceptedAt).toEqual(NOW);
  });

  it("stores a Trip Pass inactive until first use, expiring at the beta end", async () => {
    await pending("cs_tp", "trip_pass");
    const body = signed(
      event("checkout.session.completed", completed("cs_tp")),
    );
    await handleStripeEvent(body.payload, body.signature, deps);
    const [pass] = await rows();
    expect(pass).toMatchObject({
      kind: "trip_pass",
      activatedAt: null,
      cityCode: null,
      requestsUsed: 0,
    });
    expect(pass!.expiresAt).toEqual(BETA_END);
  });

  it("caps the Annual at the beta end", async () => {
    await pending("cs_an", "annual");
    const body = signed(
      event(
        "checkout.session.completed",
        completed("cs_an", {
          payment_intent: null,
          subscription: "sub_1",
          customer: "cus_1",
        }),
      ),
    );
    await handleStripeEvent(body.payload, body.signature, deps);
    const [annual] = await rows();
    expect(annual).toMatchObject({ kind: "annual", stripeRef: "sub_1" });
    expect(annual!.expiresAt).toEqual(BETA_END);
  });

  it("gives the Annual a year when the beta ends later", async () => {
    deps.betaEndsAt = new Date("2028-01-01T00:00:00Z");
    await pending("cs_an2", "annual");
    const body = signed(
      event(
        "checkout.session.completed",
        completed("cs_an2", { payment_intent: null, subscription: "sub_2" }),
      ),
    );
    await handleStripeEvent(body.payload, body.signature, deps);
    const [annual] = await rows();
    expect(annual!.expiresAt).toEqual(new Date("2027-12-10T12:00:00Z"));
  });

  it("creates the entitlement already revoked when the refund came first", async () => {
    await pending("cs_r", "check_pack");
    const refund = signed(
      event("charge.refunded", {
        id: "ch_1",
        object: "charge",
        payment_intent: "pi_cs_r",
        customer: null,
      }),
    );
    expect(
      await handleStripeEvent(refund.payload, refund.signature, deps),
    ).toEqual({ status: 200, handled: "revocation_pending" });

    const body = signed(event("checkout.session.completed", completed("cs_r")));
    await handleStripeEvent(body.payload, body.signature, deps);
    const [granted] = await rows();
    expect(granted!.revokedAt).toEqual(NOW);
    expect(await db.select().from(pendingRevocations)).toHaveLength(0);
    const [purchase] = await db.select().from(purchases);
    expect(purchase!.status).toBe("refunded");
  });

  it("revokes on a dispute after the purchase", async () => {
    await pending("cs_d", "check_pack");
    const body = signed(event("checkout.session.completed", completed("cs_d")));
    await handleStripeEvent(body.payload, body.signature, deps);
    const dispute = signed(
      event("charge.dispute.created", {
        id: "dp_1",
        object: "dispute",
        payment_intent: "pi_cs_d",
      }),
    );
    expect(
      await handleStripeEvent(dispute.payload, dispute.signature, deps),
    ).toEqual({ status: 200, handled: "revoked" });
    const [granted] = await rows();
    expect(granted!.revokedAt).toEqual(NOW);
    const [purchase] = await db.select().from(purchases);
    expect(purchase!.status).toBe("disputed");
  });

  it("extends the Annual on renewal, but never after the cancellation", async () => {
    deps.betaEndsAt = null;
    await pending("cs_y", "annual");
    const start = signed(
      event(
        "checkout.session.completed",
        completed("cs_y", { payment_intent: null, subscription: "sub_y" }),
      ),
    );
    await handleStripeEvent(start.payload, start.signature, deps);

    const periodEnd = Math.floor(
      new Date("2028-12-10T12:00:00Z").getTime() / 1000,
    );
    const renewal = (id: string) =>
      event("invoice.paid", {
        id,
        object: "invoice",
        billing_reason: "subscription_cycle",
        parent: { subscription_details: { subscription: "sub_y" } },
        lines: { data: [{ period: { end: periodEnd } }] },
      });
    const paid = signed(renewal("in_1"));
    expect(await handleStripeEvent(paid.payload, paid.signature, deps)).toEqual(
      { status: 200, handled: "extended" },
    );
    expect((await rows())[0]!.expiresAt).toEqual(
      new Date("2028-12-10T12:00:00Z"),
    );

    const endedAt = Math.floor(
      new Date("2027-06-01T00:00:00Z").getTime() / 1000,
    );
    const deleted = signed(
      event("customer.subscription.deleted", {
        id: "sub_y",
        object: "subscription",
        ended_at: endedAt,
      }),
    );
    await handleStripeEvent(deleted.payload, deleted.signature, deps);
    expect((await rows())[0]!.expiresAt).toEqual(
      new Date("2027-06-01T00:00:00Z"),
    );

    // A renewal delivered after the cancellation changes nothing.
    const late = signed(renewal("in_2"));
    await handleStripeEvent(late.payload, late.signature, deps);
    expect((await rows())[0]!.expiresAt).toEqual(
      new Date("2027-06-01T00:00:00Z"),
    );
  });

  it("refuses a livemode event with 400 and writes no rows", async () => {
    await pending("cs_live", "check_pack");
    const body = signed(
      event(
        "checkout.session.completed",
        completed("cs_live", { livemode: true }),
        true,
      ),
    );
    expect(await handleStripeEvent(body.payload, body.signature, deps)).toEqual(
      { status: 400, handled: "livemode" },
    );
    expect(await rows()).toHaveLength(0);
    expect(await db.select().from(stripeEvents)).toHaveLength(0);
  });

  it("refuses a bad signature with 400", async () => {
    await pending("cs_bad", "check_pack");
    const body = signed(
      event("checkout.session.completed", completed("cs_bad")),
    );
    expect(
      await handleStripeEvent(body.payload, "t=1,v1=deadbeef", deps),
    ).toEqual({ status: 400, handled: "bad_signature" });
    expect(
      await handleStripeEvent(`${body.payload} `, body.signature, deps),
    ).toEqual({ status: 400, handled: "bad_signature" });
    expect(await rows()).toHaveLength(0);
  });

  it("frees the slot of an expired checkout", async () => {
    await pending("cs_exp", "trip_pass");
    const body = signed(
      event("checkout.session.expired", {
        id: "cs_exp",
        object: "checkout.session",
        livemode: false,
      }),
    );
    expect(await handleStripeEvent(body.payload, body.signature, deps)).toEqual(
      { status: 200, handled: "expired" },
    );
    const [purchase] = await db.select().from(purchases);
    expect(purchase!.status).toBe("failed");
  });

  it("does not grant an unpaid (async) checkout until it is paid", async () => {
    await pending("cs_async", "check_pack");
    const open = signed(
      event(
        "checkout.session.completed",
        completed("cs_async", { payment_status: "unpaid" }),
      ),
    );
    expect(await handleStripeEvent(open.payload, open.signature, deps)).toEqual(
      { status: 200, handled: "unpaid" },
    );
    expect(await rows()).toHaveLength(0);
    const paid = signed(
      event("checkout.session.async_payment_succeeded", completed("cs_async")),
    );
    expect(await handleStripeEvent(paid.payload, paid.signature, deps)).toEqual(
      { status: 200, handled: "fulfilled" },
    );
    expect(await rows()).toHaveLength(1);
  });
});

// Task 20: the webhook reports what the emails need (the route sends them after the
// response, so a mail failure never fails the delivery).
describe("handleStripeEvent email hooks (PGlite)", () => {
  let db: Db;
  let userId: string;

  beforeAll(async () => {
    db = await createTestDb();
  }, PGLITE_START_TIMEOUT_MS);

  afterAll(async () => {
    await closeTestDb(db);
  });

  beforeEach(async () => {
    await db.execute(
      sql`truncate ${users}, ${stripeEvents}, ${pendingRevocations} cascade`,
    );
    const [user] = await db
      .insert(users)
      .values({ clerkUserId: "billing_mail", locale: "en" })
      .returning();
    userId = user!.id;
    await db.insert(purchases).values({
      userId,
      slot: 1,
      stripeSessionId: "cs_mail",
      product: "trip_pass",
      amountEur: "4.99",
      status: "pending",
    });
  });

  it("asks for one receipt per fulfilled purchase, and a reminder resync on revocation", async () => {
    const receipt = vi.fn();
    const passesChanged = vi.fn();
    const deps: WebhookDeps = {
      db,
      webhookSecret: SECRET,
      now: () => NOW,
      betaEndsAt: BETA_END,
      notify: { receipt, passesChanged },
    };
    const paid = signed(
      event("checkout.session.completed", completed("cs_mail")),
    );
    await handleStripeEvent(paid.payload, paid.signature, deps);
    await handleStripeEvent(paid.payload, paid.signature, deps);
    expect(receipt).toHaveBeenCalledTimes(1);
    expect(receipt).toHaveBeenCalledWith(userId, "trip_pass");

    const refund = signed(
      event("charge.refunded", {
        id: "ch_mail",
        object: "charge",
        payment_intent: "pi_cs_mail",
        customer: null,
      }),
    );
    await handleStripeEvent(refund.payload, refund.signature, deps);
    expect(passesChanged).toHaveBeenCalledWith(userId);
  });
});
