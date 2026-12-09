import { sql } from "drizzle-orm";
import type { Actor } from "@/server/auth/types";
import type { Feedback } from "@/server/db/schema";
import type { Db } from "@/server/db/types";

type IdRows = { rows: { id: string }[] };

/**
 * Stores thumbs up/down on a completed request of this actor. One atomic
 * `update … where id and owner … returning`: only the owner can write it (an unknown id,
 * someone else's request and a request that did not complete all give `false`, so the
 * answer never tells them apart). The owner may change their mind.
 */
export async function setFeedback(
  actor: Actor,
  requestId: string,
  feedback: Feedback,
  db: Db,
): Promise<boolean> {
  const owner =
    actor.kind === "user"
      ? sql`user_id = ${actor.userId}::uuid`
      : sql`anon_id = ${actor.anonId}::uuid`;
  const result = (await db.execute(sql`
    update requests set feedback = ${feedback}::text
    where id = ${requestId}::uuid and ${owner} and status = 'completed'
    returning id
  `)) as unknown as IdRows;
  return result.rows.length > 0;
}
