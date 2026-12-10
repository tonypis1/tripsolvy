import { sql } from "drizzle-orm";
import type { Actor } from "@/server/auth/types";
import type { Db } from "@/server/db/types";

type Rows = { rows: { id: string }[] };

/**
 * "Go" on a Now proposal: sets `go_at` once (the first Go wins, later ones change
 * nothing) and remembers the place in `result.goPlaceId`. A set `go_at` is what counts
 * as `NOW_MINUTES_SAVED_PER_GO` minutes saved (Task 16 reads it), so a request counts
 * once however often Go is pressed.
 *
 * One statement: the conditional update runs in a CTE and the outer select confirms
 * the request is this actor's completed Now request that proposed `placeId`. `false`
 * for an unknown id, someone else's request, a request that did not complete, or a
 * place that was not proposed: the answer never tells them apart.
 */
export async function markGo(
  actor: Actor,
  requestId: string,
  placeId: string,
  now: Date,
  db: Db,
): Promise<boolean> {
  const owner =
    actor.kind === "user"
      ? sql`user_id = ${actor.userId}::uuid`
      : sql`anon_id = ${actor.anonId}::uuid`;
  const target = sql`id = ${requestId}::uuid and ${owner} and kind = 'now'
    and status = 'completed'
    and result->'optionIds' @> jsonb_build_array(${placeId}::text)`;
  const result = (await db.execute(sql`
    with go as (
      update requests set
        go_at = ${now.toISOString()}::timestamptz,
        result = result || jsonb_build_object('goPlaceId', ${placeId}::text)
      where ${target} and go_at is null
      returning id
    )
    select id from go
    union
    select id from requests where ${target}
  `)) as unknown as Rows;
  return result.rows.length > 0;
}
