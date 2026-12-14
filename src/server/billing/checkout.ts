import { sql } from "drizzle-orm";
import { BETA } from "@/config/beta";
import type { Locale } from "@/i18n/routing";
import type { Db } from "@/server/db/types";
import { PRODUCT_CENTS, STRIPE_PRODUCTS, type ProductKey } from "./products";
import type { StripeGateway } from "./stripe";

export type CheckoutDeps = {
  db: Db;
  stripe: StripeGateway;
  now: () => Date;
  /** Absolute origin for the success and cancel URLs. */
  siteUrl: string;
  /** Localized Checkout texts (from messages/*). */
  copy: { waiver: string; submit: string };
};

export type CheckoutRefusal = "limit_reached" | "pass_active";

type Rows<T> = { rows: T[] };

/** Stripe's shortest allowed Checkout lifetime: an abandoned checkout frees its slot then. */
const CHECKOUT_TTL_MS = 30 * 60_000;

const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

/**
 * A Trip Pass that still counts as active: not revoked, and either not used yet (and
 * not past the beta end) or inside its 72 h. A Trip Pass checkout still pending counts
 * too, so two tabs cannot buy two passes.
 */
async function hasActivePass(
  userId: string,
  now: Date,
  db: Db,
): Promise<boolean> {
  const result = (await db.execute(sql`
    select 1 from entitlements
    where user_id = ${userId}::uuid and kind = 'trip_pass' and revoked_at is null
      and (expires_at is null or expires_at > ${ts(now)})
    union all
    select 1 from purchases
    where user_id = ${userId}::uuid and product = 'trip_pass' and status = 'pending'
    limit 1
  `)) as unknown as Rows<unknown>;
  return result.rows.length > 0;
}

/**
 * Takes the lowest free purchase slot (1..BETA.maxTestPurchasesPerUser) with a pending
 * row, in ONE statement. A concurrent checkout that picked the same slot hits the
 * partial unique index and inserts nothing (`on conflict do nothing`); the caller then
 * retries once with a fresh read. Failed purchases do not hold a slot.
 */
async function claimSlot(
  userId: string,
  product: ProductKey,
  now: Date,
  db: Db,
): Promise<string | null> {
  const amount = (PRODUCT_CENTS[product] / 100).toFixed(2);
  const result = (await db.execute(sql`
    insert into purchases (user_id, slot, product, amount_eur, livemode, status, created_at)
    select ${userId}::uuid, s.slot, ${product}::text, ${amount}::numeric, false,
      'pending', ${ts(now)}
    from generate_series(1, ${BETA.maxTestPurchasesPerUser}::int) as s(slot)
    where not exists (
      select 1 from purchases p
      where p.user_id = ${userId}::uuid and p.slot = s.slot and p.status <> 'failed'
    )
    order by s.slot
    limit 1
    on conflict do nothing
    returning id
  `)) as unknown as Rows<{ id: string }>;
  return result.rows[0]?.id ?? null;
}

/**
 * Opens a Stripe Checkout Session (test mode) for one product. Refuses with
 * `limit_reached` once the user holds 3 purchases (any status but failed) and with
 * `pass_active` for a Trip Pass while one is active, unused or still being paid.
 * The pending purchase row is written before Stripe is called and gets the session id
 * after; a Stripe failure marks it failed (freeing the slot) and rethrows.
 */
export async function createCheckout(
  userId: string,
  product: ProductKey,
  locale: Locale,
  deps: CheckoutDeps,
): Promise<{ url: string } | { error: CheckoutRefusal }> {
  const now = deps.now();
  if (product === "trip_pass" && (await hasActivePass(userId, now, deps.db))) {
    return { error: "pass_active" };
  }

  const purchaseId =
    (await claimSlot(userId, product, now, deps.db)) ??
    (await claimSlot(userId, product, now, deps.db));
  if (!purchaseId) return { error: "limit_reached" };

  const base = `${deps.siteUrl.replace(/\/+$/, "")}/${locale}/app/pass`;
  const config = STRIPE_PRODUCTS[product];
  try {
    const session = await deps.stripe.createCheckoutSession({
      mode: config.mode,
      lookupKey: config.lookupKey,
      userId,
      purchaseId,
      product,
      locale,
      successUrl: `${base}?checkout=success&product=${product}&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${base}?checkout=canceled`,
      waiverText: deps.copy.waiver,
      submitText: deps.copy.submit,
      expiresAt: new Date(now.getTime() + CHECKOUT_TTL_MS),
    });
    await deps.db.execute(sql`
      update purchases set stripe_session_id = ${session.id}
      where id = ${purchaseId}::uuid and stripe_session_id is null
    `);
    return { url: session.url };
  } catch (error) {
    await deps.db.execute(sql`
      update purchases set status = 'failed'
      where id = ${purchaseId}::uuid and status = 'pending'
    `);
    throw error;
  }
}

/**
 * Opens the Stripe Customer Portal for the user's Annual plan (cancel, invoices,
 * payment method). `no_subscription` when the user has no paid Annual.
 */
export async function createPortal(
  userId: string,
  locale: Locale,
  deps: Pick<CheckoutDeps, "db" | "stripe" | "siteUrl">,
): Promise<{ url: string } | { error: "no_subscription" }> {
  const result = (await deps.db.execute(sql`
    select stripe_customer_id from purchases
    where user_id = ${userId}::uuid and product = 'annual'
      and status in ('paid', 'canceled') and stripe_customer_id is not null
    order by created_at desc
    limit 1
  `)) as unknown as Rows<{ stripe_customer_id: string }>;
  const customer = result.rows[0]?.stripe_customer_id;
  if (!customer) return { error: "no_subscription" };
  const returnUrl = `${deps.siteUrl.replace(/\/+$/, "")}/${locale}/app/pass`;
  return deps.stripe.createPortalSession(customer, returnUrl);
}
