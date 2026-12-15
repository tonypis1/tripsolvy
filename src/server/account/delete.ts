import { sql } from "drizzle-orm";
import type { Db } from "@/server/db/types";
import { logError } from "@/server/log";
import type { PhotoStore } from "@/server/photos/store";

export type AccountDeps = {
  db: Db;
  /** Null when the photo opt-in was never enabled (nothing stored). */
  photos: PhotoStore | null;
  /** Cancels a scheduled email (the Trip Pass reminder). */
  cancelScheduled: (emailId: string) => Promise<void>;
  /** Deletes the sign-in identity (Clerk Backend API; a no-op with the stub). */
  deleteIdentity: (clerkUserId: string) => Promise<void>;
};

type Rows<T> = { rows: T[] };
type Deleted = {
  clerk: string | null;
  keys: string[] | string | null;
  reminders: string[] | string | null;
};

const asList = (value: string[] | string | null): string[] =>
  typeof value === "string" ? (JSON.parse(value) as string[]) : (value ?? []);

/**
 * Deletes an account and everything that points at it (Task 21): requests (with their
 * photo rows and shared verdicts), trips, entitlements, test purchases (ruling: no
 * accounting duty in test mode; revisit for live payments), the redeemed invite, the
 * anonymous first-use session behind it, and the user row.
 *
 * ONE statement (Neon HTTP has no interactive transactions): every delete is a CTE of
 * the same statement, so it is all or nothing, and the foreign keys (NO ACTION) are
 * checked once at its end. The photo keys and reminder ids are read in the same
 * snapshot. Then, best effort: the stored photos and the scheduled emails are removed,
 * and the Clerk identity is deleted (which also ends its sessions).
 *
 * Idempotent: a second call finds no user and returns `{ deleted: false }`.
 */
export async function deleteAccount(
  userId: string,
  deps: AccountDeps,
): Promise<{ deleted: boolean }> {
  const result = (await deps.db.execute(sql`
    with
    inv as (select id from invites where redeemed_by_user_id = ${userId}::uuid),
    anon as (
      select id from anon_sessions
      where merged_into_user_id = ${userId}::uuid
        or invite_id in (select id from inv)
    ),
    owned as (
      select id from requests
      where user_id = ${userId}::uuid or anon_id in (select id from anon)
    ),
    keys as (
      select coalesce(json_agg(storage_key), '[]'::json) as v from photos
      where request_id in (select id from owned)
    ),
    reminders as (
      select coalesce(json_agg(reminder_email_id), '[]'::json) as v
      from entitlements
      where user_id = ${userId}::uuid and reminder_email_id is not null
    ),
    d_shares as (
      delete from shared_verdicts
      where user_id = ${userId}::uuid or anon_id in (select id from anon)
        or request_id in (select id from owned)
      returning 1
    ),
    d_requests as (
      delete from requests where id in (select id from owned) returning 1
    ),
    d_trips as (
      delete from trips
      where user_id = ${userId}::uuid or anon_id in (select id from anon)
      returning 1
    ),
    d_entitlements as (
      delete from entitlements where user_id = ${userId}::uuid returning 1
    ),
    d_purchases as (
      delete from purchases where user_id = ${userId}::uuid returning 1
    ),
    d_anon as (
      delete from anon_sessions where id in (select id from anon) returning 1
    ),
    d_invites as (
      delete from invites where id in (select id from inv) returning 1
    ),
    d_user as (
      delete from users where id = ${userId}::uuid returning clerk_user_id
    )
    select (select clerk_user_id from d_user) as clerk,
      (select v from keys) as keys,
      (select v from reminders) as reminders
  `)) as unknown as Rows<Deleted>;

  const row = result.rows[0];
  if (!row?.clerk) return { deleted: false };

  for (const emailId of asList(row.reminders)) {
    try {
      await deps.cancelScheduled(emailId);
    } catch (error) {
      logError("account", "reminder cancel failed", error);
    }
  }
  const keys = asList(row.keys);
  if (keys.length > 0 && deps.photos) {
    try {
      await deps.photos.delete(keys);
    } catch (error) {
      // The rows are gone; the store also expires photos on its own (30 days).
      logError("account", "photo delete failed", error);
    }
  }
  try {
    await deps.deleteIdentity(row.clerk);
  } catch (error) {
    // The data is gone; only the sign-in identity (an email) is left, and signing in
    // again shows the "beta is closed" screen. Logged for a manual clean-up.
    logError("account", "identity delete failed", error);
  }
  return { deleted: true };
}
