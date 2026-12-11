import { sql } from "drizzle-orm";
import type { Db } from "@/server/db/types";
import type { SharedVerdictPayload } from "@/server/db/schema";
import { ownerSql, type HistoryOwner } from "@/server/history/service";

type Deps = { db: Db; now: () => Date };
type Rows<T> = { rows: T[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The public copy of a completed Check, built in SQL from the stored result: verdict,
 * confidence, city, item names with their typical range, hidden costs, the tip, the
 * scams and the UI locale. Never the prices asked, the savings, the photo or the owner.
 */
const PAYLOAD = sql`jsonb_build_object(
  'verdict', r.result->'verdict',
  'confidence', r.result->'confidence',
  'city', to_jsonb(r.city_code),
  'items', coalesce((
    select jsonb_agg(jsonb_build_object('name', i->'name', 'rangeEur', i->'rangeEur')
      order by n)
    from jsonb_array_elements(r.result->'items') with ordinality as e(i, n)
  ), '[]'::jsonb),
  'hiddenCosts', coalesce(r.result->'hiddenCosts', '[]'::jsonb),
  'instead', coalesce(r.result->'instead', '""'::jsonb),
  'scams', coalesce(r.result->'scams', '[]'::jsonb),
  'locale', to_jsonb(coalesce(r.input_summary->>'locale', 'en'))
)`;

async function insertShare(
  owner: HistoryOwner,
  requestId: string,
  now: Date,
  db: Db,
): Promise<string | null> {
  const result = (await db.execute(sql`
    with existing as (
      select id from shared_verdicts
      where request_id = ${requestId}::uuid and deleted_at is null
        and ${ownerSql(owner)}
    ),
    inserted as (
      insert into shared_verdicts (request_id, user_id, anon_id, payload, created_at)
      select r.id, r.user_id, r.anon_id, ${PAYLOAD}, ${now.toISOString()}::timestamptz
      from requests r
      where r.id = ${requestId}::uuid and r.kind = 'check' and r.status = 'completed'
        and r.result ? 'verdict' and ${ownerSql(owner)}
        and not exists (select 1 from existing)
      on conflict do nothing
      returning id
    )
    select id from existing
    union all
    select id from inserted
  `)) as unknown as Rows<{ id: string }>;
  return result.rows[0]?.id ?? null;
}

/**
 * Shares one of the owner's completed Checks and returns the share id. Idempotent: a
 * request already shared returns the same id. Null when the request is not the
 * owner's, not a Check or not completed. One statement (plus one retry when a
 * concurrent share won the unique index), so no transaction is needed.
 */
export async function createShare(
  owner: HistoryOwner,
  requestId: string,
  deps: Deps,
): Promise<{ id: string } | null> {
  if (!UUID.test(requestId)) return null;
  const now = deps.now();
  const id =
    (await insertShare(owner, requestId, now, deps.db)) ??
    (await insertShare(owner, requestId, now, deps.db));
  return id ? { id } : null;
}

/** The public payload of a live share, or null (unknown, deleted, or its request gone). */
export async function loadShare(
  id: string,
  deps: Pick<Deps, "db">,
): Promise<SharedVerdictPayload | null> {
  if (!UUID.test(id)) return null;
  const result = (await deps.db.execute(sql`
    select payload from shared_verdicts
    where id = ${id}::uuid and deleted_at is null
  `)) as unknown as Rows<{ payload: SharedVerdictPayload }>;
  return result.rows[0]?.payload ?? null;
}

/** Stops a share (the page then answers 404). False when it is not the owner's. */
export async function deleteShare(
  owner: HistoryOwner,
  id: string,
  deps: Deps,
): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const result = (await deps.db.execute(sql`
    update shared_verdicts set deleted_at = ${deps.now().toISOString()}::timestamptz
    where id = ${id}::uuid and deleted_at is null and ${ownerSql(owner)}
    returning id
  `)) as unknown as Rows<{ id: string }>;
  return result.rows.length > 0;
}
