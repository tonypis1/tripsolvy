import { sql } from "drizzle-orm";
import { BETA } from "@/config/beta";
import type { Db } from "@/server/db/types";
import { logError } from "@/server/log";
import type { PhotoStore } from "@/server/photos/store";

export type AnonPurgeDeps = {
  db: Db;
  /** Null when no photo store was ever connected (nothing stored). */
  photos: PhotoStore | null;
  now: () => Date;
  /** Overrides `BETA.endsAt` (tests). Undefined → `BETA.endsAt`. */
  betaEndsAt?: Date | null;
};

type Rows<T> = { rows: T[] };

/**
 * A `reserved` request younger than this may still be in flight, so its session waits
 * for the next run. Functions stop after 5 minutes at most: an older one was abandoned.
 */
const IN_FLIGHT_MS = 60 * 60 * 1000;

function betaEnd(deps: AnonPurgeDeps): Date | null {
  if (deps.betaEndsAt !== undefined) return deps.betaEndsAt;
  return BETA.endsAt ? new Date(BETA.endsAt) : null;
}

/**
 * Once the beta has ended, deletes every anonymous session that never became an account,
 * with its requests (and their photos), trips and shared verdicts, as the privacy notice
 * promises. Returns how many sessions went. Before the end, or with no end date, it does
 * nothing; a second run finds nothing left.
 *
 * ONE statement (Neon HTTP has no interactive transactions), all or nothing. The deletes
 * repeat the ownership condition on their own rows, so a session merged into an account
 * at the same moment keeps its requests and trips. Invites stay: they are not use data.
 */
export async function purgeAnonymousUse(deps: AnonPurgeDeps): Promise<number> {
  const now = deps.now();
  const end = betaEnd(deps);
  if (!end || now < end) return 0;

  const inFlightSince = new Date(now.getTime() - IN_FLIGHT_MS).toISOString();
  const result = (await deps.db.execute(sql`
    with
    anon as (
      select id from anon_sessions a
      where merged_into_user_id is null
        and not exists (
          select 1 from requests r
          where r.anon_id = a.id and r.status = 'reserved'
            and r.created_at > ${inFlightSince}::timestamptz
        )
    ),
    d_shares as (
      delete from shared_verdicts where anon_id in (select id from anon)
      returning 1
    ),
    d_requests as (
      delete from requests where anon_id in (select id from anon) returning id
    ),
    d_trips as (
      delete from trips where anon_id in (select id from anon) returning 1
    ),
    d_anon as (
      delete from anon_sessions
      where id in (select id from anon) and merged_into_user_id is null
      returning 1
    )
    select
      (select count(*)::int from d_anon) as count,
      coalesce(
        (select json_agg(storage_key) from photos
          where request_id in (select id from d_requests)),
        '[]'::json
      ) as keys
  `)) as unknown as Rows<{ count: number; keys: string[] | string }>;

  const row = result.rows[0];
  const keys: string[] =
    typeof row?.keys === "string"
      ? (JSON.parse(row.keys) as string[])
      : (row?.keys ?? []);
  if (keys.length > 0 && deps.photos) {
    try {
      await deps.photos.delete(keys);
    } catch (error) {
      // The rows are gone; the store also expires photos on its own (30 days).
      logError("anon", "photo delete failed", error);
    }
  }
  return Number(row?.count ?? 0);
}
