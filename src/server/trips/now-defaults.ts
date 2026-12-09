import { sql } from "drizzle-orm";
import type { CityCode } from "@/config/cities";
import { parseNowDefaults, type NowDefaults } from "@/lib/now-defaults";
import type { Db } from "@/server/db/types";
import { TRIP_IDLE_HOURS, type TripOwner } from "./service";

type Rows<T> = { rows: T[] };

/**
 * The owner's current trip (latest trip, last request under 72 h ago) with its
 * remembered Now choices, or null without one. A stored value that no longer parses
 * reads as no choices.
 */
export async function activeTripNow(
  owner: TripOwner,
  now: Date,
  db: Db,
): Promise<{ city: CityCode; nowDefaults: NowDefaults | null } | null> {
  const column = sql.raw("userId" in owner ? "user_id" : "anon_id");
  const ownerId = "userId" in owner ? owner.userId : owner.anonId;
  const result = (await db.execute(sql`
    select city_code, now_defaults from trips
    where ${column} = ${ownerId}::uuid
      and coalesce(last_request_at, started_at)
        > ${now.toISOString()}::timestamptz - make_interval(hours => ${TRIP_IDLE_HOURS}::int)
    order by coalesce(last_request_at, started_at) desc, started_at desc
    limit 1
  `)) as unknown as Rows<{ city_code: CityCode; now_defaults: unknown }>;
  const row = result.rows[0];
  if (!row) return null;
  return {
    city: row.city_code,
    nowDefaults: parseNowDefaults(row.now_defaults),
  };
}

/**
 * Remembers a signed-in user's Now choices on the trip of one of their requests (the
 * trip the request was counted on). One statement; `false` when the request is not
 * the user's or has no trip.
 */
export async function saveNowDefaults(
  userId: string,
  requestId: string,
  defaults: NowDefaults,
  db: Db,
): Promise<boolean> {
  const result = (await db.execute(sql`
    update trips set now_defaults = ${JSON.stringify(defaults)}::jsonb
    where id = (
      select trip_id from requests
      where id = ${requestId}::uuid and user_id = ${userId}::uuid
    ) and user_id = ${userId}::uuid
    returning id
  `)) as unknown as Rows<{ id: string }>;
  return result.rows.length > 0;
}
