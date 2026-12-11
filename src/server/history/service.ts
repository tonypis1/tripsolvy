import { sql, type SQL } from "drizzle-orm";
import type { CityCode } from "@/config/cities";
import type { Confidence, Verdict } from "@/server/check/schema";
import type { RequestKind } from "@/server/db/schema";
import type { Db } from "@/server/db/types";
import { logError } from "@/server/log";
import type { PhotoStore } from "@/server/photos/store";
import type { TripOwner } from "@/server/trips/service";
import { savingsTotals, type SavingsTotals } from "./savings";

export type HistoryOwner = TripOwner;

export type NowHistoryItem = {
  id: string;
  kind: "now";
  createdAt: Date;
  city: CityCode;
  /** The place chosen with Go, else the first proposal (OpenStreetMap name, D41). */
  name: string | null;
  reason: string | null;
  went: boolean;
};

export type CheckHistoryItem = {
  id: string;
  kind: "check";
  createdAt: Date;
  city: CityCode;
  verdict: Verdict | null;
  confidence: Confidence | null;
  savedEur: number;
};

export type HistoryItem = NowHistoryItem | CheckHistoryItem;

export type TripGroup = {
  tripId: string | null;
  city: CityCode;
  /** Newest first. */
  items: HistoryItem[];
};

export type HistoryDeps = { db: Db; photos?: PhotoStore | null };

type Rows<T> = { rows: T[] };

type HistoryRow = {
  id: string;
  trip_id: string | null;
  kind: RequestKind;
  city_code: CityCode;
  created_at: string | Date;
  go_at: string | Date | null;
  result: Record<string, unknown> | null;
};

export function ownerSql(owner: HistoryOwner): SQL {
  return "userId" in owner
    ? sql`user_id = ${owner.userId}::uuid`
    : sql`anon_id = ${owner.anonId}::uuid`;
}

const asDate = (value: string | Date) =>
  value instanceof Date ? value : new Date(value);

type StoredOption = { placeId?: unknown; name?: unknown; reason?: unknown };

function nowItem(row: HistoryRow): NowHistoryItem {
  const result = row.result ?? {};
  const options = [
    result.primary,
    result.planB,
    ...(Array.isArray(result.spins) ? (result.spins as unknown[]) : []),
  ].filter((o): o is StoredOption => typeof o === "object" && o !== null);
  const chosen =
    options.find((o) => o.placeId === result.goPlaceId) ?? options[0];
  return {
    id: row.id,
    kind: "now",
    createdAt: asDate(row.created_at),
    city: row.city_code,
    name: typeof chosen?.name === "string" ? chosen.name : null,
    reason: typeof chosen?.reason === "string" ? chosen.reason : null,
    went: row.go_at !== null,
  };
}

function checkItem(row: HistoryRow): CheckHistoryItem {
  const result = row.result ?? {};
  return {
    id: row.id,
    kind: "check",
    createdAt: asDate(row.created_at),
    city: row.city_code,
    verdict: (result.verdict as Verdict | undefined) ?? null,
    confidence: (result.confidence as Confidence | undefined) ?? null,
    savedEur: typeof result.savedEur === "number" ? result.savedEur : 0,
  };
}

/**
 * The owner's completed requests, newest first, grouped by trip (a group is ordered by
 * its newest request). Refused, refunded, failed and in-flight requests are not history.
 */
export async function listHistory(
  owner: HistoryOwner,
  deps: HistoryDeps,
): Promise<TripGroup[]> {
  const result = (await deps.db.execute(sql`
    select id, trip_id, kind, city_code, created_at, go_at, result
    from requests
    where ${ownerSql(owner)} and status = 'completed'
    order by created_at desc, id
  `)) as unknown as Rows<HistoryRow>;

  const groups = new Map<string, TripGroup>();
  for (const row of result.rows) {
    const key = row.trip_id ?? `request:${row.id}`;
    let group = groups.get(key);
    if (!group) {
      group = { tripId: row.trip_id, city: row.city_code, items: [] };
      groups.set(key, group);
    }
    group.items.push(row.kind === "now" ? nowItem(row) : checkItem(row));
  }
  return [...groups.values()];
}

/** Savings counters over the owner's completed requests. */
export async function loadSavings(
  owner: HistoryOwner,
  deps: HistoryDeps,
): Promise<SavingsTotals> {
  const result = (await deps.db.execute(sql`
    select kind, go_at, (result->>'savedEur')::numeric as saved_eur
    from requests
    where ${ownerSql(owner)} and status = 'completed'
  `)) as unknown as Rows<{
    kind: RequestKind;
    go_at: string | Date | null;
    saved_eur: string | number | null;
  }>;
  return savingsTotals(
    result.rows.map((row) => ({
      kind: row.kind,
      goAt: row.go_at === null ? null : asDate(row.go_at),
      savedEur: row.saved_eur === null ? null : Number(row.saved_eur),
    })),
  );
}

/**
 * Deletes the owner's requests matching `filter` in ONE statement and returns how many
 * went. The storage keys of their opted-in photos are read in the same statement (same
 * snapshot); the photo rows and shared verdicts go with the request by cascade. A
 * request still `reserved` (in flight) is never deleted: its settlement must find it.
 */
async function deleteWhere(
  owner: HistoryOwner,
  filter: SQL,
  deps: HistoryDeps,
): Promise<number> {
  const result = (await deps.db.execute(sql`
    with gone as (
      delete from requests
      where ${ownerSql(owner)} and status <> 'reserved' and ${filter}
      returning id
    )
    select
      (select count(*)::int from gone) as count,
      coalesce(
        (select json_agg(storage_key) from photos
          where request_id in (select id from gone)),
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
      logError("history", "photo delete failed", error);
    }
  }
  return Number(row?.count ?? 0);
}

/**
 * Deletes one history item of this owner, with its photo and shared verdict. `false`
 * for an unknown id, someone else's request or one still in flight (indistinguishable).
 */
export async function deleteHistoryItem(
  owner: HistoryOwner,
  requestId: string,
  deps: HistoryDeps,
): Promise<boolean> {
  return (await deleteWhere(owner, sql`id = ${requestId}::uuid`, deps)) > 0;
}

/** Deletes all of this owner's history (every settled or refused request). */
export async function deleteAllHistory(
  owner: HistoryOwner,
  deps: HistoryDeps,
): Promise<number> {
  return deleteWhere(owner, sql`true`, deps);
}
