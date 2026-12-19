// Drizzle schema. Pure table definitions: safe to import from tests and from drizzle-kit.
// After changing it, run `pnpm db:generate` and commit the new migration in `drizzle/`.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  CITY_CODES,
  LAUNCH_CITY_CODES,
  type CityCode,
  type LaunchCityCode,
} from "@/config/cities";
import { BUDGET_LEVELS } from "@/server/budget/levels";

export const WAITLIST_LOCALES = ["en", "it"] as const;
export const WAITLIST_CITIES = CITY_CODES;
export const WAITLIST_TRAVEL_PARTIES = [
  "solo",
  "couple",
  "friends",
  "family",
  "work",
  "other",
] as const;

export type WaitlistLocale = (typeof WAITLIST_LOCALES)[number];
export type WaitlistCity = (typeof WAITLIST_CITIES)[number];
export type WaitlistTravelParty = (typeof WAITLIST_TRAVEL_PARTIES)[number];

const inList = (values: readonly string[]) =>
  sql.raw(values.map((value) => `'${value}'`).join(", "));

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const waitlist = pgTable(
  "waitlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Stored lower-cased: the domain layer normalizes (trim + lowercase) before insert,
    // so the plain unique constraint is enough to prevent duplicates.
    email: text("email").notNull().unique(),
    locale: text("locale").$type<WaitlistLocale>().notNull(),
    nextCity: text("next_city").$type<WaitlistCity>(),
    travelParty: text("travel_party").$type<WaitlistTravelParty>(),
    // sha256 hex of the opt-in token; the raw token is only ever in the email links.
    // Unique: links look rows up by this hash, so a lookup matches at most one row.
    tokenHash: text("token_hash").notNull().unique(),
    tokenExpiresAt: timestamptz("token_expires_at").notNull(),
    lastSentAt: timestamptz("last_sent_at"),
    sends24h: integer("sends_24h").notNull().default(0),
    sendsWindowStart: timestamptz("sends_window_start"),
    confirmedAt: timestamptz("confirmed_at"),
    consentTextVersion: text("consent_text_version").notNull(),
    // HMAC of the client IP; raw IPs are never stored.
    ipHash: text("ip_hash"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    // Defence in depth for the normalization above.
    check(
      "waitlist_email_lowercase_check",
      sql`${table.email} = lower(${table.email})`,
    ),
    check(
      "waitlist_locale_check",
      sql`${table.locale} in (${inList(WAITLIST_LOCALES)})`,
    ),
    check(
      "waitlist_next_city_check",
      sql`${table.nextCity} in (${inList(WAITLIST_CITIES)})`,
    ),
    check(
      "waitlist_travel_party_check",
      sql`${table.travelParty} in (${inList(WAITLIST_TRAVEL_PARTIES)})`,
    ),
  ],
);

// Unsubscribed addresses: only sha256(normalized email) is kept, never the address.
export const waitlistSuppressions = pgTable("waitlist_suppressions", {
  emailHash: text("email_hash").primaryKey(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

// One-off notices emailed to the waitlist (for example the beta notice, D45): one row
// per address and notice, so a rerun of the sender never emails anyone twice. Removed
// with the waitlist row (unsubscribe, purge).
export const waitlistNotices = pgTable(
  "waitlist_notices",
  {
    waitlistId: uuid("waitlist_id")
      .notNull()
      .references(() => waitlist.id, { onDelete: "cascade" }),
    notice: text("notice").notNull(),
    sentAt: timestamptz("sent_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.waitlistId, table.notice] })],
);

export const USER_LOCALES = WAITLIST_LOCALES;
export const REQUEST_KINDS = ["now", "check"] as const;
export const REQUEST_STATUSES = [
  "reserved",
  "completed",
  "refunded",
  "failed",
  "refused",
] as const;
export const GRANT_SOURCES = [
  "anon",
  "free",
  "trip_pass",
  "annual",
  "check_pack",
] as const;
export const FEEDBACK_VALUES = ["up", "down"] as const;
export const ENTITLEMENT_KINDS = [
  "free",
  "trip_pass",
  "check_pack",
  "annual",
] as const;

export const PURCHASE_PRODUCTS = ["trip_pass", "check_pack", "annual"] as const;
export const PURCHASE_STATUSES = [
  "pending",
  "paid",
  "failed",
  "refunded",
  "disputed",
  "canceled",
] as const;

export type PurchaseProduct = (typeof PURCHASE_PRODUCTS)[number];
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
export type RequestKind = (typeof REQUEST_KINDS)[number];
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export type GrantSource = (typeof GRANT_SOURCES)[number];
export type Feedback = (typeof FEEDBACK_VALUES)[number];
export type EntitlementKind = (typeof ENTITLEMENT_KINDS)[number];

// Closed-beta app accounts. Identity lives in Clerk; only its user id is stored here.
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkUserId: text("clerk_user_id").notNull().unique(),
    locale: text("locale").$type<WaitlistLocale>().notNull(),
    passReminders: boolean("pass_reminders").notNull().default(true),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    deletedAt: timestamptz("deleted_at"),
  },
  (table) => [
    check(
      "users_locale_check",
      sql`${table.locale} in (${inList(USER_LOCALES)})`,
    ),
  ],
);

// Invite codes: only a hash is stored. One invite is redeemed by at most one user, and a
// user redeems at most one invite. Double redemption of one code is stopped by a
// conditional update in the redeem service, not by a constraint.
export const invites = pgTable("invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  codeHash: text("code_hash").notNull().unique(),
  waitlistId: uuid("waitlist_id").references(() => waitlist.id, {
    onDelete: "set null",
  }),
  redeemedByUserId: uuid("redeemed_by_user_id")
    .unique()
    .references(() => users.id),
  redeemedAt: timestamptz("redeemed_at"),
  revokedAt: timestamptz("revoked_at"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

// Anonymous first-use session, one per invite. No IP or device data is stored (data
// minimisation): the per-IP invite limit lives in the rate limiter only.
export const anonSessions = pgTable("anon_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  inviteId: uuid("invite_id")
    .unique()
    .references(() => invites.id),
  usedAt: timestamptz("used_at"),
  mergedIntoUserId: uuid("merged_into_user_id").references(() => users.id),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id),
    anonId: uuid("anon_id").references(() => anonSessions.id),
    cityCode: text("city_code").$type<CityCode>().notNull(),
    startedAt: timestamptz("started_at").notNull().defaultNow(),
    lastRequestAt: timestamptz("last_request_at"),
    nowDefaults: jsonb("now_defaults"),
  },
  (table) => [
    index("trips_user_id_idx").on(table.userId),
    index("trips_anon_id_idx").on(table.anonId),
    check(
      "trips_owner_check",
      sql`num_nonnulls(${table.userId}, ${table.anonId}) = 1`,
    ),
    check(
      "trips_city_check",
      sql`${table.cityCode} in (${inList(CITY_CODES)})`,
    ),
  ],
);

export const entitlements = pgTable(
  "entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    kind: text("kind").$type<EntitlementKind>().notNull(),
    creditsNow: integer("credits_now"),
    creditsCheck: integer("credits_check"),
    requestsUsed: integer("requests_used").notNull().default(0),
    periodStart: timestamptz("period_start"),
    cityCode: text("city_code").$type<CityCode>(),
    startsAt: timestamptz("starts_at").notNull(),
    activatedAt: timestamptz("activated_at"),
    expiresAt: timestamptz("expires_at"),
    revokedAt: timestamptz("revoked_at"),
    // Null for non-Stripe entitlements (free, admin grants); Stripe ones store false in
    // test mode and true in live mode.
    livemode: boolean("livemode"),
    stripeRef: text("stripe_ref"),
    // Trip Pass only: the Resend id of the scheduled "pass expiring" email (Task 20),
    // kept so it can be cancelled (revocation, opt-out, account deletion).
    reminderEmailId: text("reminder_email_id"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("entitlements_user_id_idx").on(table.userId),
    check(
      "entitlements_kind_check",
      sql`${table.kind} in (${inList(ENTITLEMENT_KINDS)})`,
    ),
    check(
      "entitlements_city_check",
      sql`${table.cityCode} in (${inList(CITY_CODES)})`,
    ),
  ],
);

export const requests = pgTable(
  "requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id),
    anonId: uuid("anon_id").references(() => anonSessions.id),
    tripId: uuid("trip_id").references(() => trips.id),
    kind: text("kind").$type<RequestKind>().notNull(),
    cityCode: text("city_code").$type<CityCode>().notNull(),
    // Never holds coordinates.
    inputSummary: jsonb("input_summary").notNull(),
    result: jsonb("result"),
    status: text("status").$type<RequestStatus>().notNull(),
    // Null only for refused rows (nothing was granted).
    grantSource: text("grant_source").$type<GrantSource>(),
    entitlementId: uuid("entitlement_id").references(() => entitlements.id),
    promptVersion: text("prompt_version"),
    model: text("model"),
    tokensIn: integer("tokens_in"),
    tokensOut: integer("tokens_out"),
    aiCostEur: numeric("ai_cost_eur", { precision: 10, scale: 5 }),
    placesCostEur: numeric("places_cost_eur", { precision: 10, scale: 5 }),
    latencyMs: integer("latency_ms"),
    feedback: text("feedback").$type<Feedback>(),
    goAt: timestamptz("go_at"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("requests_user_id_idx").on(table.userId),
    index("requests_anon_id_idx").on(table.anonId),
    check(
      "requests_owner_check",
      sql`num_nonnulls(${table.userId}, ${table.anonId}) = 1`,
    ),
    check(
      "requests_kind_check",
      sql`${table.kind} in (${inList(REQUEST_KINDS)})`,
    ),
    check(
      "requests_city_check",
      sql`${table.cityCode} in (${inList(CITY_CODES)})`,
    ),
    check(
      "requests_status_check",
      sql`${table.status} in (${inList(REQUEST_STATUSES)})`,
    ),
    check(
      "requests_grant_source_check",
      sql`${table.grantSource} in (${inList(GRANT_SOURCES)})`,
    ),
    check(
      "requests_grant_source_required_check",
      sql`${table.grantSource} is not null or ${table.status} = 'refused'`,
    ),
    check(
      "requests_feedback_check",
      sql`${table.feedback} in (${inList(FEEDBACK_VALUES)})`,
    ),
  ],
);

// Check photos kept only when the user ticked the per-photo opt-in. Holds the storage
// key only, never the image. Deleted with its request.
export const photos = pgTable(
  "photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => requests.id, { onDelete: "cascade" }),
    storageKey: text("storage_key").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("photos_request_id_idx").on(table.requestId)],
);

// Monthly AI/Places spend against the ceiling, one row per 'YYYY-MM'.
export const budgetState = pgTable(
  "budget_state",
  {
    month: text("month").primaryKey(),
    spentEur: numeric("spent_eur", { precision: 10, scale: 5 })
      .notNull()
      .default("0"),
    ceilingEur: numeric("ceiling_eur", { precision: 10, scale: 2 })
      .notNull()
      .default("150"),
    alertedLevel: text("alerted_level").notNull().default("ok"),
  },
  (table) => [
    check(
      "budget_state_month_check",
      sql`${table.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
    ),
    check(
      "budget_state_alerted_level_check",
      sql`${table.alertedLevel} in (${inList(BUDGET_LEVELS)})`,
    ),
  ],
);

// Stripe test-mode purchases (Task 17). A row is written as `pending` before the
// Checkout Session is created, so the per-user limit (BETA.maxTestPurchasesPerUser) is
// enforced by a unique slot: each non-failed purchase holds one of slots 1..3, and two
// concurrent checkouts cannot take the same slot (partial unique index). A failed or
// expired checkout frees its slot.
export const purchases = pgTable(
  "purchases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    slot: integer("slot").notNull(),
    // Null until the Checkout Session exists.
    stripeSessionId: text("stripe_session_id").unique(),
    product: text("product").$type<PurchaseProduct>().notNull(),
    amountEur: numeric("amount_eur", { precision: 10, scale: 2 }).notNull(),
    livemode: boolean("livemode").notNull().default(false),
    status: text("status").$type<PurchaseStatus>().notNull(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    stripeCustomerId: text("stripe_customer_id"),
    // When the buyer ticked the withdrawal waiver (Checkout terms acceptance).
    waiverAcceptedAt: timestamptz("waiver_accepted_at"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("purchases_user_id_idx").on(table.userId),
    uniqueIndex("purchases_user_slot_live_idx")
      .on(table.userId, table.slot)
      .where(sql`${table.status} <> 'failed'`),
    check(
      "purchases_product_check",
      sql`${table.product} in (${inList(PURCHASE_PRODUCTS)})`,
    ),
    check(
      "purchases_status_check",
      sql`${table.status} in (${inList(PURCHASE_STATUSES)})`,
    ),
    check("purchases_slot_check", sql`${table.slot} between 1 and 3`),
  ],
);

// Stripe event ids already processed (webhook idempotency).
export const stripeEvents = pgTable("stripe_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  processedAt: timestamptz("processed_at").notNull().defaultNow(),
});

// A refund or dispute that arrived before its purchase: applied when the purchase lands.
export const pendingRevocations = pgTable("pending_revocations", {
  stripeRef: text("stripe_ref").primaryKey(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

// A Check verdict shared by link (/s/[id]). `payload` is a copy of the public part of
// the result only (no photo, no prices asked, no user data). One live share per request;
// deleting the share sets `deleted_at` (the page answers 404), deleting the request
// removes the row.
export const sharedVerdicts = pgTable(
  "shared_verdicts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => requests.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id),
    anonId: uuid("anon_id").references(() => anonSessions.id),
    payload: jsonb("payload").$type<SharedVerdictPayload>().notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    deletedAt: timestamptz("deleted_at"),
  },
  (table) => [
    uniqueIndex("shared_verdicts_request_live_idx")
      .on(table.requestId)
      .where(sql`${table.deletedAt} is null`),
    check(
      "shared_verdicts_owner_check",
      sql`num_nonnulls(${table.userId}, ${table.anonId}) = 1`,
    ),
  ],
);

export type SharedVerdictPayload = {
  verdict: "green" | "yellow" | "red";
  confidence: "high" | "medium" | "low";
  city: CityCode;
  items: { name: string; rangeEur: [number, number] }[];
  hiddenCosts: string[];
  instead: string;
  scams: string[];
  locale: "en" | "it";
};

// Local copy of the OpenStreetMap places of the launch cities (D42, ODbL: the UI
// credits "© OpenStreetMap contributors"). Refreshed by the daily cron, one city per
// run; a failed refresh keeps the old rows. `tags` holds only the keys the app reads
// (amenity, tourism, historic, leisure, cuisine, opening_hours).
export const osmPlaces = pgTable(
  "osm_places",
  {
    // "osm:node:123" | "osm:way:45" | "osm:relation:6"
    id: text("id").primaryKey(),
    city: text("city").$type<LaunchCityCode>().notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    name: text("name").notNull(),
    tags: jsonb("tags").$type<Record<string, string>>().notNull(),
    refreshedAt: timestamptz("refreshed_at").notNull(),
  },
  (table) => [
    index("osm_places_city_lat_idx").on(table.city, table.lat),
    check(
      "osm_places_city_check",
      sql`${table.city} in (${inList(LAUNCH_CITY_CODES)})`,
    ),
  ],
);

export type WaitlistRow = typeof waitlist.$inferSelect;
export type NewWaitlistRow = typeof waitlist.$inferInsert;
export type WaitlistSuppressionRow = typeof waitlistSuppressions.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type InviteRow = typeof invites.$inferSelect;
export type AnonSessionRow = typeof anonSessions.$inferSelect;
export type TripRow = typeof trips.$inferSelect;
export type RequestRow = typeof requests.$inferSelect;
export type EntitlementRow = typeof entitlements.$inferSelect;
export type PhotoRow = typeof photos.$inferSelect;
export type BudgetStateRow = typeof budgetState.$inferSelect;
export type OsmPlaceRow = typeof osmPlaces.$inferSelect;
export type PurchaseRow = typeof purchases.$inferSelect;
export type SharedVerdictRow = typeof sharedVerdicts.$inferSelect;
