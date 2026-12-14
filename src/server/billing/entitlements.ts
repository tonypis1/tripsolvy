import { sql } from "drizzle-orm";
import { BETA } from "@/config/beta";
import type { CityCode } from "@/config/cities";
import { FAIR_USE } from "@/config/pricing";
import type { Db } from "@/server/db/types";

type Deps = { db: Db; now: () => Date };
type Rows<T> = { rows: T[] };

export type TripPassStatus =
  | { state: "unused" }
  | {
      state: "active";
      city: CityCode;
      expiresAt: Date;
      requestsUsed: number;
      requestsMax: number;
    };

export type PassStatus = {
  tripPass: TripPassStatus | null;
  /** Check credits left on live Check Packs. */
  checkCredits: number;
  annual: {
    expiresAt: Date | null;
    requestsUsed: number;
    requestsMax: number;
  } | null;
  /** Test purchases still allowed in the beta (failed ones do not count). */
  purchasesLeft: number;
  /** An activated Trip Pass has run out and no other Trip Pass is live. */
  tripPassEnded: boolean;
};

const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;
const toDate = (value: string | Date | null) =>
  value === null ? null : new Date(value);

/**
 * What the pass page shows: the live Trip Pass (unused, or active with its city, end
 * and requests used out of 40), the Check Pack credits left, the Annual with this
 * month's requests out of 60, and how many test purchases are left. One read.
 */
export async function loadPassStatus(
  userId: string,
  deps: Deps,
): Promise<PassStatus> {
  const now = deps.now();
  const live = sql`user_id = ${userId}::uuid and revoked_at is null
    and starts_at <= ${ts(now)} and (expires_at is null or expires_at > ${ts(now)})`;
  const result = (await deps.db.execute(sql`
    select
      (select row_to_json(t) from (
        select activated_at, city_code, expires_at, requests_used
        from entitlements where kind = 'trip_pass' and ${live}
        order by activated_at is null, created_at
        limit 1) t) as trip_pass,
      (select coalesce(sum(credits_check), 0)::int from entitlements
        where kind = 'check_pack' and ${live}) as check_credits,
      (select row_to_json(t) from (
        select expires_at,
          case when period_start >= date_trunc('month', ${ts(now)}, 'UTC')
            then requests_used else 0 end as requests_used
        from entitlements where kind = 'annual' and ${live}
        order by expires_at desc nulls first
        limit 1) t) as annual,
      (select count(*)::int from purchases
        where user_id = ${userId}::uuid and status <> 'failed') as purchases,
      exists (select 1 from entitlements
        where user_id = ${userId}::uuid and kind = 'trip_pass'
          and revoked_at is null and activated_at is not null
          and expires_at <= ${ts(now)}) as trip_pass_ended
  `)) as unknown as Rows<{
    trip_pass: {
      activated_at: string | null;
      city_code: CityCode | null;
      expires_at: string | null;
      requests_used: number;
    } | null;
    check_credits: number;
    annual: { expires_at: string | null; requests_used: number } | null;
    purchases: number;
    trip_pass_ended: boolean;
  }>;
  const row = result.rows[0]!;
  const pass = row.trip_pass;
  return {
    tripPass: !pass
      ? null
      : pass.activated_at && pass.city_code && pass.expires_at
        ? {
            state: "active",
            city: pass.city_code,
            expiresAt: new Date(pass.expires_at),
            requestsUsed: pass.requests_used,
            requestsMax: FAIR_USE.tripPassRequests,
          }
        : { state: "unused" },
    checkCredits: Number(row.check_credits),
    annual: row.annual
      ? {
          expiresAt: toDate(row.annual.expires_at),
          requestsUsed: Number(row.annual.requests_used),
          requestsMax: FAIR_USE.annualRequestsPerMonth,
        }
      : null,
    purchasesLeft: Math.max(
      0,
      BETA.maxTestPurchasesPerUser - Number(row.purchases),
    ),
    tripPassEnded: Boolean(row.trip_pass_ended) && !pass,
  };
}

/**
 * Operator credit changes (spec §9.4), on free credits only, never on paid ones.
 * `grant` adds a free entitlement holding `amount` Now or Check credits. `revoke` takes
 * up to `amount` from the user's live free grants, newest first, in one statement.
 * Returns how many credits were added or taken.
 */
export async function adjustCredits(
  userId: string,
  action: "grant" | "revoke",
  kind: "now" | "check",
  amount: number,
  deps: Deps,
): Promise<number> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("amount must be a positive integer");
  }
  const now = deps.now();
  const column = sql.raw(kind === "now" ? "credits_now" : "credits_check");

  if (action === "grant") {
    await deps.db.execute(sql`
      insert into entitlements (user_id, kind, ${column}, starts_at)
      values (${userId}::uuid, 'free', ${amount}::int, ${ts(now)})
    `);
    return amount;
  }

  const result = (await deps.db.execute(sql`
    with live as (
      select id, coalesce(${column}, 0) as held,
        sum(coalesce(${column}, 0)) over (order by created_at desc, id) as upto
      from entitlements
      where user_id = ${userId}::uuid and kind = 'free' and revoked_at is null
        and coalesce(${column}, 0) > 0
    ),
    taken as (
      select id, least(held, ${amount}::int - (upto - held)) as take
      from live where upto - held < ${amount}::int
    ),
    updated as (
      update entitlements e set ${column} = e.${column} - taken.take
      from taken where e.id = taken.id
      returning taken.take
    )
    select coalesce(sum(take), 0)::int as taken from updated
  `)) as unknown as Rows<{ taken: number }>;
  return Number(result.rows[0]?.taken ?? 0);
}
