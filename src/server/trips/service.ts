import { sql, type SQL } from "drizzle-orm";
import type { CityCode } from "@/config/cities";
import type { Db } from "@/server/db/types";

/** A trip ends after this many hours without requests. */
export const TRIP_IDLE_HOURS = 72;

export type TripOwner = { userId: string } | { anonId: string };

type Rows<T> = { rows: T[] };

/**
 * CTEs that resolve the owner's current trip for a request in `city` at `now`, ending
 * in a `trip` CTE with exactly one id (when `gate` holds). The latest trip continues
 * when it is in the same city and its last request was under 72 h ago; otherwise a new
 * trip starts. `gate` (a SQL condition) lets `reserve` touch or create the trip only
 * when the credit was actually debited, in the same statement.
 */
export function tripCtes(
  owner: TripOwner,
  city: CityCode,
  now: Date,
  gate: SQL = sql`true`,
): SQL {
  const column = sql.raw("userId" in owner ? "user_id" : "anon_id");
  const ownerId = "userId" in owner ? owner.userId : owner.anonId;
  const at = sql`${now.toISOString()}::timestamptz`;
  return sql`
    latest_trip as (
      select id, city_code, coalesce(last_request_at, started_at) as seen_at
      from trips
      where ${column} = ${ownerId}::uuid
      order by coalesce(last_request_at, started_at) desc, started_at desc
      limit 1
    ), current_trip as (
      select id from latest_trip
      where city_code = ${city}::text
        and seen_at > ${at} - make_interval(hours => ${TRIP_IDLE_HOURS}::int)
    ), touched_trip as (
      update trips
      set last_request_at = greatest(coalesce(last_request_at, started_at), ${at})
      where id in (select id from current_trip) and (${gate})
      returning id
    ), new_trip as (
      insert into trips (${column}, city_code, started_at, last_request_at)
      select ${ownerId}::uuid, ${city}::text, ${at}, ${at}
      where not exists (select 1 from current_trip) and (${gate})
      returning id
    ), trip as (
      select id from touched_trip union all select id from new_trip
    )`;
}

/**
 * The trip id for a request by `owner` in `city` at `now` (continues or starts a trip).
 * One statement. Two concurrent first requests may each start a trip; harmless.
 */
export async function resolveTrip(
  owner: TripOwner,
  city: CityCode,
  now: Date,
  db: Db,
): Promise<string> {
  const result = (await db.execute(
    sql`with ${tripCtes(owner, city, now)} select id from trip`,
  )) as unknown as Rows<{ id: string }>;
  const row = result.rows[0];
  if (!row) throw new Error("resolveTrip: no trip row");
  return row.id;
}

/**
 * The city of the owner's current trip (latest trip, last request under 72 h ago), or
 * null. Used to pre-select the city in Check.
 */
export async function activeTripCity(
  owner: TripOwner,
  now: Date,
  db: Db,
): Promise<CityCode | null> {
  const column = sql.raw("userId" in owner ? "user_id" : "anon_id");
  const ownerId = "userId" in owner ? owner.userId : owner.anonId;
  const result = (await db.execute(sql`
    select city_code from trips
    where ${column} = ${ownerId}::uuid
      and coalesce(last_request_at, started_at)
        > ${now.toISOString()}::timestamptz - make_interval(hours => ${TRIP_IDLE_HOURS}::int)
    order by coalesce(last_request_at, started_at) desc, started_at desc
    limit 1
  `)) as unknown as Rows<{ city_code: CityCode }>;
  return result.rows[0]?.city_code ?? null;
}
