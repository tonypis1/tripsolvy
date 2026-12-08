import { eq, sql } from "drizzle-orm";
import type { Locale } from "@/i18n/routing";
import { users } from "@/server/db/schema";
import type { Db } from "@/server/db/types";

type IdRows = { rows: { id: string }[] };

/**
 * Returns the app user for a Clerk user id, creating it on first sight. Read-first: an
 * existing user (every request after the first) costs one select and no write. Only a
 * missing user goes through the upsert, which creates the user and grants the free
 * entitlement (3 Now + 3 Check) in ONE statement: the Neon HTTP driver has no
 * interactive transactions, and the user and the grant must appear together or not at all.
 * `on conflict do nothing` keeps the grant exactly-once when two first requests race.
 * An existing user keeps its stored locale.
 */
export async function ensureUser(
  clerkUserId: string,
  locale: Locale,
  db?: Db,
): Promise<{ userId: string; created: boolean }> {
  // Lazy: keeps the server-only database client out of unit tests that pass their own db.
  const database = db ?? (await (await import("@/server/db/client")).getDb());
  const [found] = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkUserId, clerkUserId))
    .limit(1);
  if (found) return { userId: found.id, created: false };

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

  // Lost the race: read the row the winner wrote.
  const existing = (await database.execute(
    sql`select id from users where clerk_user_id = ${clerkUserId}`,
  )) as unknown as IdRows;
  const row = existing.rows[0];
  if (!row) throw new Error("ensureUser: user row not found after upsert");
  return { userId: row.id, created: false };
}
