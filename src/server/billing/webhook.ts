import { sql, type SQL } from "drizzle-orm";
import type Stripe from "stripe";
import { BETA } from "@/config/beta";
import type { PurchaseProduct } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { logError, logWarn } from "@/server/log";
import { verifyStripeEvent } from "./stripe";

export type WebhookDeps = {
  db: Db;
  webhookSecret: string;
  now: () => Date;
  /** Defaults to BETA.endsAt. Every beta entitlement stops there at the latest. */
  betaEndsAt?: Date | null;
  /**
   * Email hooks (Task 20), called once per fresh event after its statement commits:
   * the route sends the emails after the response, so a mail failure never fails a
   * delivery (Stripe would retry and the gate would answer "duplicate").
   */
  notify?: {
    receipt(userId: string, product: PurchaseProduct): void;
    /** A pass was revoked: its scheduled reminder must be cancelled. */
    passesChanged(userId: string): void;
  };
};

export type WebhookResult = { status: 200 | 400; handled: string };

type Rows<T> = { rows: T[] };
/** `rows`: what the `hits` CTE returned (user_id, kind), for the email hooks. */
type Outcome = {
  fresh: number;
  hits: number;
  rows?: { user_id: string; kind?: string }[] | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ts = (date: Date | null) =>
  sql`${date ? date.toISOString() : null}::timestamptz`;
const txt = (value: string | null) => sql`${value}::text`;

/** Stripe fields that may be an id string or an expanded object. */
function idOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id: unknown }).id;
    return typeof id === "string" ? id : null;
  }
  return null;
}

const fromUnix = (seconds: number | null | undefined) =>
  typeof seconds === "number" && seconds > 0 ? new Date(seconds * 1000) : null;

/**
 * Wraps one handler statement with the idempotency gate: the event id is inserted
 * first (`on conflict do nothing`) and every later CTE runs only when that insert
 * returned a row. One statement, so no transaction is needed (Neon HTTP).
 * `body` must define a CTE named `hits` and end with a comma.
 */
async function gated(
  db: Db,
  event: Stripe.Event,
  now: Date,
  body: SQL,
): Promise<Outcome> {
  const result = (await db.execute(sql`
    with ev as (
      insert into stripe_events (id, type, processed_at)
      values (${event.id}, ${event.type}, ${ts(now)})
      on conflict do nothing
      returning id
    ),
    ${body}
    done as (select 1)
    select (select count(*) from ev)::int as fresh,
      (select count(*) from hits)::int as hits,
      (select json_agg(h) from hits h) as rows
  `)) as unknown as Rows<Outcome>;
  return result.rows[0] ?? { fresh: 0, hits: 0 };
}

/** Marks the event processed and does nothing else. */
async function recordOnly(db: Db, event: Stripe.Event, now: Date) {
  return gated(db, event, now, sql`hits as (select 1 where false),`);
}

/**
 * A paid Checkout Session: the pending purchase becomes paid (or refunded when a
 * refund or dispute arrived first) and the entitlement is created in the same
 * statement. Trip Pass: inactive until first use, until the beta end. Annual: a year,
 * capped at the beta end. Check Pack: 5 Check credits, no expiry (as the paywall says).
 */
async function fulfill(
  db: Db,
  event: Stripe.Event,
  session: Stripe.Checkout.Session,
  now: Date,
  cap: Date | null,
) {
  const pi = idOf(session.payment_intent);
  const sub = idOf(session.subscription);
  const cus = idOf(session.customer);
  const metaId = session.metadata?.purchaseId;
  const purchaseId = metaId && UUID.test(metaId) ? metaId : null;
  const waiver = session.consent?.terms_of_service === "accepted";
  const ref = sub ?? pi ?? session.id;

  return gated(
    db,
    event,
    now,
    sql`
    p as (
      update purchases set
        status = case when exists (
          select 1 from pending_revocations r
          where r.stripe_ref = ${txt(pi)}
            or (purchases.product = 'annual' and r.stripe_ref = ${txt(cus)})
        ) then 'refunded' else 'paid' end,
        stripe_payment_intent_id = ${txt(pi)},
        stripe_subscription_id = ${txt(sub)},
        stripe_customer_id = ${txt(cus)},
        waiver_accepted_at = ${ts(waiver ? now : null)}
      where status = 'pending' and exists (select 1 from ev)
        and (stripe_session_id = ${session.id}
          or (stripe_session_id is null and id = ${purchaseId}::uuid))
      returning user_id, product, status
    ),
    rev as (
      delete from pending_revocations
      where stripe_ref in (${txt(pi)}, ${txt(cus)})
        and exists (select 1 from p where status = 'refunded')
      returning stripe_ref
    ),
    hits as (
      insert into entitlements
        (user_id, kind, credits_check, starts_at, expires_at, revoked_at, livemode, stripe_ref)
      select user_id, product,
        case when product = 'check_pack' then 5 end,
        ${ts(now)},
        case product
          when 'annual'
            then least(${ts(now)} + interval '1 year', ${ts(cap)})
          when 'trip_pass' then ${ts(cap)}
          end,
        case when status = 'refunded' then ${ts(now)} end,
        false, ${ref}
      from p
      returning id, user_id, kind, revoked_at
    ),
  `,
  );
}

/**
 * A refund or a dispute: revokes the entitlement of the matching purchase (by payment
 * intent, or by customer for the Annual, whose charges come from invoices). When no
 * purchase matches yet, the refs are parked in pending_revocations for fulfill.
 */
async function revoke(
  db: Db,
  event: Stripe.Event,
  pi: string | null,
  cus: string | null,
  status: "refunded" | "disputed",
  now: Date,
) {
  return gated(
    db,
    event,
    now,
    sql`
    p as (
      update purchases set status = ${status}
      where exists (select 1 from ev)
        and status in ('paid', 'refunded', 'disputed', 'canceled')
        and (stripe_payment_intent_id = ${txt(pi)}
          or (product = 'annual' and stripe_customer_id = ${txt(cus)}))
      returning user_id, coalesce(stripe_subscription_id, stripe_payment_intent_id,
        stripe_session_id) as ref
    ),
    hits as (
      update entitlements set revoked_at = coalesce(revoked_at, ${ts(now)})
      where (user_id, stripe_ref) in (select user_id, ref from p)
      returning id, user_id
    ),
    parked as (
      insert into pending_revocations (stripe_ref, created_at)
      select v.r, ${ts(now)} from (values (${txt(pi)}), (${txt(cus)})) as v(r)
      where v.r is not null and exists (select 1 from ev)
        and not exists (select 1 from p)
      on conflict do nothing
      returning stripe_ref
    ),
  `,
  );
}

/** A renewal of the Annual: the entitlement runs to the new period end (beta-capped). */
async function extend(
  db: Db,
  event: Stripe.Event,
  sub: string,
  periodEnd: Date,
  now: Date,
  cap: Date | null,
) {
  return gated(
    db,
    event,
    now,
    sql`
    hits as (
      update entitlements set expires_at = least(${ts(periodEnd)}, ${ts(cap)})
      where exists (select 1 from ev) and kind = 'annual' and stripe_ref = ${sub}
        and revoked_at is null
        and exists (
          select 1 from purchases
          where stripe_subscription_id = ${sub} and status = 'paid'
        )
      returning id
    ),
  `,
  );
}

/** The Annual was canceled and has ended: it stops at `ended_at`, never later. */
async function endSubscription(
  db: Db,
  event: Stripe.Event,
  sub: string,
  endedAt: Date,
  now: Date,
) {
  return gated(
    db,
    event,
    now,
    sql`
    p as (
      update purchases set status = 'canceled'
      where exists (select 1 from ev) and stripe_subscription_id = ${sub}
        and status = 'paid'
      returning id
    ),
    hits as (
      update entitlements set expires_at = least(expires_at, ${ts(endedAt)})
      where exists (select 1 from ev) and kind = 'annual' and stripe_ref = ${sub}
      returning id
    ),
  `,
  );
}

/** An expired or failed checkout: the pending purchase fails and frees its slot. */
async function failCheckout(
  db: Db,
  event: Stripe.Event,
  sessionId: string,
  now: Date,
) {
  return gated(
    db,
    event,
    now,
    sql`
    hits as (
      update purchases set status = 'failed'
      where exists (select 1 from ev) and stripe_session_id = ${sessionId}
        and status = 'pending'
      returning id
    ),
  `,
  );
}

function result(outcome: Outcome, handled: string): WebhookResult {
  return { status: 200, handled: outcome.fresh ? handled : "duplicate" };
}

/**
 * Handles one Stripe webhook delivery. Verifies the signature on the raw body, refuses
 * live-mode events (the beta is test mode only), and applies each event once.
 */
export async function handleStripeEvent(
  rawBody: string,
  signature: string,
  deps: WebhookDeps,
): Promise<WebhookResult> {
  let event: Stripe.Event;
  try {
    event = verifyStripeEvent(rawBody, signature, deps.webhookSecret);
  } catch {
    return { status: 400, handled: "bad_signature" };
  }
  if (event.livemode) {
    logError("billing", "live-mode Stripe event refused", event.id);
    return { status: 400, handled: "livemode" };
  }

  const { db } = deps;
  const now = deps.now();
  const cap =
    deps.betaEndsAt !== undefined
      ? deps.betaEndsAt
      : BETA.endsAt
        ? new Date(BETA.endsAt)
        : null;

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      if (
        session.payment_status !== "paid" &&
        session.payment_status !== "no_payment_required"
      ) {
        return result(await recordOnly(db, event, now), "unpaid");
      }
      const outcome = await fulfill(db, event, session, now, cap);
      for (const row of outcome.rows ?? []) {
        const granted = row as {
          user_id: string;
          kind: PurchaseProduct;
          revoked_at: unknown;
        };
        // A purchase refunded before it landed gets no receipt.
        if (!granted.revoked_at)
          deps.notify?.receipt(granted.user_id, granted.kind);
      }
      if (outcome.fresh && !outcome.hits) {
        logWarn(
          "billing",
          "paid session without a pending purchase",
          session.id,
        );
        return { status: 200, handled: "no_purchase" };
      }
      return result(outcome, "fulfilled");
    }
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed":
      return result(
        await failCheckout(db, event, event.data.object.id, now),
        "expired",
      );
    case "charge.refunded":
    case "charge.dispute.created": {
      const object = event.data.object;
      const pi = idOf(object.payment_intent);
      const cus = "customer" in object ? idOf(object.customer) : null;
      const status = event.type === "charge.refunded" ? "refunded" : "disputed";
      const outcome = await revoke(db, event, pi, cus, status, now);
      for (const userId of new Set(
        (outcome.rows ?? []).map((r) => r.user_id),
      )) {
        deps.notify?.passesChanged(userId);
      }
      return result(outcome, outcome.hits ? "revoked" : "revocation_pending");
    }
    case "invoice.paid": {
      const invoice = event.data.object;
      const sub = idOf(invoice.parent?.subscription_details?.subscription);
      const periodEnd = fromUnix(
        Math.max(0, ...invoice.lines.data.map((line) => line.period.end)),
      );
      if (
        invoice.billing_reason !== "subscription_cycle" ||
        !sub ||
        !periodEnd
      ) {
        return result(await recordOnly(db, event, now), "ignored");
      }
      const outcome = await extend(db, event, sub, periodEnd, now, cap);
      return result(outcome, outcome.hits ? "extended" : "not_extended");
    }
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      const endedAt = fromUnix(subscription.ended_at) ?? now;
      return result(
        await endSubscription(db, event, subscription.id, endedAt, now),
        "canceled",
      );
    }
    default:
      return { status: 200, handled: "ignored" };
  }
}
