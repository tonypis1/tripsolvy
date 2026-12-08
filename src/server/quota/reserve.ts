import { eq, sql, type SQL } from "drizzle-orm";
import { BETA } from "@/config/beta";
import type { CityCode } from "@/config/cities";
import { FAIR_USE, PRICES } from "@/config/pricing";
import type { Actor } from "@/server/auth/types";
import { anonSessions, entitlements, requests } from "@/server/db/schema";
import { tripCtes } from "@/server/trips/service";
import { decide, monthStart } from "./decide";
import type {
  GrantSource,
  QuotaDeps,
  QuotaRefusal,
  QuotaRefused,
  QuotaState,
  RequestKind,
  RequestRecord,
  ReserveResult,
} from "./types";

type Rows<T> = { rows: T[] };

// A conditional update that hits 0 rows (another request spent the credit first) is
// followed by one fresh load + decision; after that the request is refused with the
// reason a fresh decision gives.
const MAX_ATTEMPTS = 2;

const ts = (date: Date) => sql`${date.toISOString()}::timestamptz`;

function owner(actor: Actor) {
  return actor.kind === "user"
    ? { userId: actor.userId, column: "user_id" as const }
    : { anonId: actor.anonId, column: "anon_id" as const };
}

function betaEnd(deps: QuotaDeps): Date | null {
  if (deps.betaEndsAt !== undefined) return deps.betaEndsAt;
  return BETA.endsAt ? new Date(BETA.endsAt) : null;
}

async function loadState(actor: Actor, deps: QuotaDeps): Promise<QuotaState> {
  if (actor.kind === "anon") {
    const [row] = await deps.db
      .select({
        usedAt: anonSessions.usedAt,
        mergedIntoUserId: anonSessions.mergedIntoUserId,
      })
      .from(anonSessions)
      .where(eq(anonSessions.id, actor.anonId))
      .limit(1);
    return {
      anonCredit: Boolean(row && !row.usedAt && !row.mergedIntoUserId),
      entitlements: [],
    };
  }
  const rows = await deps.db
    .select({
      id: entitlements.id,
      kind: entitlements.kind,
      creditsNow: entitlements.creditsNow,
      creditsCheck: entitlements.creditsCheck,
      requestsUsed: entitlements.requestsUsed,
      periodStart: entitlements.periodStart,
      cityCode: entitlements.cityCode,
      startsAt: entitlements.startsAt,
      activatedAt: entitlements.activatedAt,
      expiresAt: entitlements.expiresAt,
      revokedAt: entitlements.revokedAt,
    })
    .from(entitlements)
    .where(eq(entitlements.userId, actor.userId));
  return { anonCredit: false, entitlements: rows };
}

/**
 * The conditional `update … returning entitlement_id` that spends one unit of the chosen
 * source. Its WHERE repeats the conditions of `decide`, so it matches 0 rows when the
 * decision went stale.
 */
function debitSql(
  actor: Actor,
  source: GrantSource,
  entitlementId: string | null,
  kind: RequestKind,
  city: CityCode,
  now: Date,
  betaEndsAt: Date | null,
): SQL {
  if (source === "anon") {
    if (actor.kind !== "anon") throw new Error("anon source for a user");
    return sql`
      update anon_sessions set used_at = ${ts(now)}
      where id = ${actor.anonId}::uuid
        and used_at is null and merged_into_user_id is null
      returning null::uuid as entitlement_id`;
  }
  if (actor.kind !== "user" || !entitlementId) {
    throw new Error(`${source} source needs a user entitlement`);
  }
  const live = sql`
    id = ${entitlementId}::uuid and user_id = ${actor.userId}::uuid
    and kind = ${source}::text and revoked_at is null and starts_at <= ${ts(now)}`;
  const notExpired = sql`(expires_at is null or expires_at > ${ts(now)})`;

  if (source === "free" || source === "check_pack") {
    const col = sql.raw(kind === "now" ? "credits_now" : "credits_check");
    return sql`
      update entitlements set ${col} = ${col} - 1
      where ${live} and ${notExpired} and ${col} > 0
      returning id as entitlement_id`;
  }

  if (source === "trip_pass") {
    // First use activates: 72 h from now, capped by the beta end and any stored expiry.
    const hours = PRICES.tripPass.hours;
    const cap = betaEndsAt ? ts(betaEndsAt) : sql`null::timestamptz`;
    return sql`
      update entitlements set
        requests_used = requests_used + 1,
        activated_at = coalesce(activated_at, ${ts(now)}),
        city_code = case when activated_at is null then ${city}::text else city_code end,
        expires_at = case
          when activated_at is null
            then least(${ts(now)} + make_interval(hours => ${hours}::int), ${cap}, expires_at)
          else expires_at end
      where ${live}
        and requests_used < ${FAIR_USE.tripPassRequests}::int
        and (
          (activated_at is null and ${notExpired})
          or (activated_at is not null and expires_at > ${ts(now)} and city_code = ${city}::text)
        )
      returning id as entitlement_id`;
  }

  // Annual: requests counted per calendar month via period_start / requests_used.
  const period = ts(monthStart(now));
  return sql`
    update entitlements set
      requests_used = case when period_start >= ${period} then requests_used + 1 else 1 end,
      period_start = case when period_start >= ${period} then period_start else ${period} end
    where ${live} and ${notExpired}
      and (period_start is null or period_start < ${period}
        or requests_used < ${FAIR_USE.annualRequestsPerMonth}::int)
    returning id as entitlement_id`;
}

/** At most one `rate_limited` refusal row per actor in this window. */
export const RATE_LIMITED_ROW_WINDOW_MS = 10 * 60_000;

/**
 * Logs one refused request (consumes nothing) so paywall views can be counted. Also for
 * refusals decided by the caller, such as `rate_limited`.
 *
 * `rate_limited` rows are throttled: a client hammering the API would otherwise write a
 * row per attempt. One conditional insert (`insert … select … where not exists`) skips
 * the row when the actor already has one from the last 10 minutes. Two attempts racing
 * in the same instant can both insert; that is harmless for a counter.
 */
export async function recordRefusal(
  actor: Actor,
  kind: RequestKind,
  city: CityCode,
  reason: QuotaRefusal,
  deps: QuotaDeps,
  passCity?: CityCode,
): Promise<void> {
  if (reason === "rate_limited") {
    const now = deps.now();
    const since = new Date(now.getTime() - RATE_LIMITED_ROW_WINDOW_MS);
    const who = owner(actor);
    const ownerId = "userId" in who ? who.userId : who.anonId;
    const column = sql.raw(who.column);
    await deps.db.execute(sql`
      insert into requests (${column}, kind, city_code, input_summary, result, status,
        grant_source, created_at)
      select ${ownerId}::uuid, ${kind}::text, ${city}::text, '{}'::jsonb,
        ${JSON.stringify({ refusal: reason })}::jsonb, 'refused', null, ${ts(now)}
      where not exists (
        select 1 from requests
        where ${column} = ${ownerId}::uuid and status = 'refused'
          and result->>'refusal' = 'rate_limited' and created_at > ${ts(since)}
      )
    `);
    return;
  }
  await deps.db.insert(requests).values({
    userId: actor.kind === "user" ? actor.userId : null,
    anonId: actor.kind === "anon" ? actor.anonId : null,
    kind,
    cityCode: city,
    inputSummary: {},
    result: passCity ? { refusal: reason, passCity } : { refusal: reason },
    status: "refused",
    grantSource: null,
    createdAt: deps.now(),
  });
}

/**
 * Reserves one unit for a request before any paid call. One statement per attempt:
 * the conditional debit, the trip (continued or started) and the `reserved` request.
 */
export async function reserve(
  actor: Actor,
  kind: RequestKind,
  city: CityCode,
  deps: QuotaDeps,
): Promise<ReserveResult> {
  const level = await deps.budgetLevel();
  const who = owner(actor);
  const ownerId = "userId" in who ? who.userId : who.anonId;

  for (let attempt = 1; ; attempt += 1) {
    const now = deps.now();
    const decision = decide(
      await loadState(actor, deps),
      kind,
      city,
      now,
      level,
    );
    if (!decision.ok) {
      await recordRefusal(
        actor,
        kind,
        city,
        decision.reason,
        deps,
        decision.passCity,
      );
      return decision;
    }

    const debit = debitSql(
      actor,
      decision.source,
      decision.entitlementId,
      kind,
      city,
      now,
      betaEnd(deps),
    );
    const result = (await deps.db.execute(sql`
      with debit as (${debit}),
      ${tripCtes(who, city, now, sql`exists (select 1 from debit)`)},
      req as (
        insert into requests (${sql.raw(who.column)}, trip_id, kind, city_code,
          input_summary, status, grant_source, entitlement_id, created_at)
        select ${ownerId}::uuid, (select id from trip), ${kind}::text, ${city}::text,
          '{}'::jsonb, 'reserved', ${decision.source}::text, debit.entitlement_id, ${ts(now)}
        from debit
        returning id, trip_id
      )
      select id, trip_id from req
    `)) as unknown as Rows<{ id: string; trip_id: string }>;

    const row = result.rows[0];
    if (row) {
      return {
        ok: true,
        requestId: row.id,
        tripId: row.trip_id,
        source: decision.source,
      };
    }
    if (attempt >= MAX_ATTEMPTS) {
      // Lost the race twice: report what the state says now (e.g. fair_use or
      // pass_other_city), falling back to no_credit if it would still grant.
      const final = decide(
        await loadState(actor, deps),
        kind,
        city,
        deps.now(),
        level,
      );
      const refusal: QuotaRefused = final.ok
        ? { ok: false, reason: "no_credit" }
        : final;
      await recordRefusal(
        actor,
        kind,
        city,
        refusal.reason,
        deps,
        refusal.passCity,
      );
      return refusal;
    }
  }
}

const json = (value: unknown) =>
  value === undefined ? null : JSON.stringify(value);
const opt = <T>(value: T | null | undefined) => value ?? null;

/**
 * Settles a reserved request. Conditional on `status = 'reserved'`, so a retry is a
 * no-op and can never refund twice. `refunded` and `failed` give the unit back in the
 * same statement (free/Check Pack credit, Trip Pass or same-month Annual request, or the
 * anonymous credit by clearing `used_at`).
 *
 * Trip Pass expiry rule: an unactivated pass carries `expires_at` = the beta end
 * (`BETA.endsAt`, or null when there is none), never a purchase-specific expiry
 * (Task 17 stores it that way). Its first use sets `activated_at`, `city_code` and
 * `expires_at = least(now + 72 h, beta end, expires_at)`. When the request that
 * activated the pass is refunded and nothing else was counted on it (`requests_used`
 * back to 0 and `activated_at` = that request's `created_at`), the pass is fresh again:
 * `activated_at` and `city_code` go back to null and `expires_at` to the beta end, so
 * a failed first request never binds the pass to a city or starts its 72 h.
 */
export async function settle(
  requestId: string,
  outcome: "completed" | "refunded" | "failed",
  record: RequestRecord,
  deps: QuotaDeps,
): Promise<void> {
  const refund = outcome !== "completed";
  const end = betaEnd(deps);
  const unactivatedExpiry = end ? ts(end) : sql`null::timestamptz`;
  // The refunded request is the one that activated this pass, and the only one on it.
  const resetPass = sql`(t.grant_source = 'trip_pass' and e.requests_used <= 1
    and e.activated_at = t.created_at)`;
  await deps.db.execute(sql`
    with target as (
      update requests set
        status = ${outcome}::text,
        input_summary = coalesce(${json(record.inputSummary)}::jsonb, input_summary),
        result = coalesce(${json(record.result)}::jsonb, result),
        prompt_version = coalesce(${opt(record.promptVersion)}::text, prompt_version),
        model = coalesce(${opt(record.model)}::text, model),
        tokens_in = coalesce(${opt(record.tokensIn)}::integer, tokens_in),
        tokens_out = coalesce(${opt(record.tokensOut)}::integer, tokens_out),
        ai_cost_eur = coalesce(${opt(record.aiCostEur)}::numeric, ai_cost_eur),
        places_cost_eur = coalesce(${opt(record.placesCostEur)}::numeric, places_cost_eur),
        latency_ms = coalesce(${opt(record.latencyMs)}::integer, latency_ms)
      where id = ${requestId}::uuid and status = 'reserved'
      returning kind, grant_source, entitlement_id, anon_id, user_id, created_at
    ), restore_entitlement as (
      update entitlements e set
        credits_now = case
          when t.kind = 'now' and t.grant_source = 'free' then e.credits_now + 1
          else e.credits_now end,
        credits_check = case
          when t.kind = 'check' and t.grant_source in ('free', 'check_pack')
            then e.credits_check + 1
          else e.credits_check end,
        requests_used = case
          when t.grant_source = 'trip_pass' then greatest(e.requests_used - 1, 0)
          when t.grant_source = 'annual'
            and e.period_start >= date_trunc('month', t.created_at, 'UTC')
            and e.period_start < date_trunc('month', t.created_at, 'UTC') + interval '1 month'
            then greatest(e.requests_used - 1, 0)
          else e.requests_used end,
        activated_at = case when ${resetPass} then null else e.activated_at end,
        city_code = case when ${resetPass} then null else e.city_code end,
        expires_at = case when ${resetPass} then ${unactivatedExpiry} else e.expires_at end
      from target t
      where ${refund}::boolean and e.id = t.entitlement_id
    ), restore_anon as (
      update anon_sessions a set used_at = null
      from target t
      where ${refund}::boolean and t.grant_source = 'anon' and a.id = t.anon_id
    ), restore_merged as (
      -- The anonymous request was merged into a user while in flight: the merge debited
      -- the matching free credit, so give that back.
      update entitlements e set
        credits_now = case when t.kind = 'now' then e.credits_now + 1 else e.credits_now end,
        credits_check = case when t.kind = 'check' then e.credits_check + 1 else e.credits_check end
      from target t
      where ${refund}::boolean and t.grant_source = 'anon' and t.user_id is not null
        and e.id = (
          select id from entitlements
          where user_id = t.user_id and kind = 'free' and revoked_at is null
          order by created_at
          limit 1
        )
    )
    select count(*) from target
  `);
}
