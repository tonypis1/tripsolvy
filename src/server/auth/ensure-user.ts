import { sql } from "drizzle-orm";
import type { Locale } from "@/i18n/routing";
import type { Db } from "@/server/db/types";

type IdRows = { rows: { id: string }[] };

/**
 * Upserts the app user for a Clerk user id and, on first creation only, grants the free
 * entitlement (3 Now + 3 Check). One SQL statement: the Neon HTTP driver has no
 * interactive transactions, and the user and the grant must appear together or not at all.
 * An existing user keeps its stored locale.
 */
export async function ensureUser(
  clerkUserId: string,
  locale: Locale,
  db?: Db,
): Promise<{ userId: string; created: boolean }> {
  // Lazy: keeps the server-only database client out of unit tests that pass their own db.
  const database = db ?? (await (await import("@/server/db/client")).getDb());
  const inserted = (await database.execute(sql`
    with new_user as (
      insert into users (clerk_user_id, locale)
      values (${clerkUserId}, ${locale})
      on conflict (clerk_user_id) do nothing
      returning id
    ), grant_free as (
      insert into entitlements (user_id, kind, credits_now, credits_check, starts_at)
      select id, 'free', 3, 3, now() from new_user
    )
    select id from new_user
  `)) as unknown as IdRows;

  const created = inserted.rows[0];
  if (created) return { userId: created.id, created: true };

  // Lost the race or the user already exists: read the row the winner wrote.
  const existing = (await database.execute(
    sql`select id from users where clerk_user_id = ${clerkUserId}`,
  )) as unknown as IdRows;
  const row = existing.rows[0];
  if (!row) throw new Error("ensureUser: user row not found after upsert");
  return { userId: row.id, created: false };
}
