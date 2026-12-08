import type { CityCode } from "@/config/cities";
import { FAIR_USE } from "@/config/pricing";
import type { BudgetLevel } from "@/server/budget/levels";
import type {
  Decision,
  EntitlementSnapshot,
  QuotaRefused,
  QuotaState,
  RequestKind,
} from "./types";

/** Start of the calendar month (UTC) that contains `now`: the Annual counting period. */
export function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function isLive(e: EntitlementSnapshot, now: Date): boolean {
  if (e.revokedAt !== null || e.startsAt > now) return false;
  return e.expiresAt === null || e.expiresAt > now;
}

function credits(e: EntitlementSnapshot, kind: RequestKind): number {
  return (kind === "now" ? e.creditsNow : e.creditsCheck) ?? 0;
}

/**
 * Picks the source for one request, or the refusal. Pure: the caller loads `state` and
 * passes the clock. Order: anonymous credit → free credits → active pass (Trip Pass,
 * then Annual) → Check Pack credits (Check only). The SQL in `reserve.ts` re-checks the
 * same conditions atomically, so a stale decision can never overspend.
 */
export function decide(
  state: QuotaState,
  kind: RequestKind,
  city: CityCode,
  now: Date,
  budgetLevel: BudgetLevel,
): Decision {
  if (budgetLevel === "all_paused") {
    return { ok: false, reason: "budget_all_paused" };
  }
  // From 100% budget, free and anonymous sources are skipped; paid ones still work.
  const freePaused = budgetLevel === "free_paused";
  let freeBlocked = false;

  if (state.anonCredit) {
    if (!freePaused) return { ok: true, source: "anon", entitlementId: null };
    freeBlocked = true;
  }

  const live = state.entitlements.filter((e) => isLive(e, now));

  const free = live.find((e) => e.kind === "free" && credits(e, kind) > 0);
  if (free) {
    if (!freePaused)
      return { ok: true, source: "free", entitlementId: free.id };
    freeBlocked = true;
  }

  let passRefusal: QuotaRefused | null = null;
  const tripPasses = live.filter((e) => e.kind === "trip_pass");
  const activated = tripPasses.filter(
    (e) => e.activatedAt !== null && e.expiresAt !== null,
  );
  const inCity = activated.find(
    (e) => e.cityCode === city && e.requestsUsed < FAIR_USE.tripPassRequests,
  );
  if (inCity) {
    return { ok: true, source: "trip_pass", entitlementId: inCity.id };
  }
  // A pass not used yet: its first use activates it in this city.
  const fresh = tripPasses.find((e) => e.activatedAt === null);
  if (fresh) {
    return { ok: true, source: "trip_pass", entitlementId: fresh.id };
  }
  for (const pass of activated) {
    if (pass.requestsUsed >= FAIR_USE.tripPassRequests) {
      passRefusal ??= { ok: false, reason: "fair_use" };
    } else if (pass.cityCode !== null && pass.cityCode !== city) {
      passRefusal ??= {
        ok: false,
        reason: "pass_other_city",
        passCity: pass.cityCode,
      };
    }
  }

  const period = monthStart(now);
  for (const annual of live.filter((e) => e.kind === "annual")) {
    const used =
      annual.periodStart !== null && annual.periodStart >= period
        ? annual.requestsUsed
        : 0;
    if (used < FAIR_USE.annualRequestsPerMonth) {
      return { ok: true, source: "annual", entitlementId: annual.id };
    }
    passRefusal ??= { ok: false, reason: "fair_use" };
  }

  if (kind === "check") {
    const pack = live.find(
      (e) => e.kind === "check_pack" && credits(e, "check") > 0,
    );
    if (pack) {
      return { ok: true, source: "check_pack", entitlementId: pack.id };
    }
  }

  if (freeBlocked) return { ok: false, reason: "budget_free_paused" };
  return passRefusal ?? { ok: false, reason: "no_credit" };
}
