// Drizzle schema. Pure table definitions: safe to import from tests and from drizzle-kit.
// After changing it, run `pnpm db:generate` and commit the new migration in `drizzle/`.
import { sql } from "drizzle-orm";
import {
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const WAITLIST_LOCALES = ["en", "it"] as const;
export const WAITLIST_CITIES = [
  "rome",
  "paris",
  "barcelona",
  "lisbon",
  "amsterdam",
  "other",
] as const;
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

export type WaitlistRow = typeof waitlist.$inferSelect;
export type NewWaitlistRow = typeof waitlist.$inferInsert;
export type WaitlistSuppressionRow = typeof waitlistSuppressions.$inferSelect;
