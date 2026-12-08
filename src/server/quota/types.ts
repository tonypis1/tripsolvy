import type { CityCode } from "@/config/cities";
import type { BudgetLevel } from "@/server/budget/levels";
import type { EntitlementRow } from "@/server/db/schema";
import type { Db } from "@/server/db/types";

export type { GrantSource, RequestKind } from "@/server/db/schema";
import type { GrantSource } from "@/server/db/schema";

export type QuotaRefusal =
  | "no_credit"
  | "pass_other_city"
  | "fair_use"
  | "budget_free_paused"
  | "budget_all_paused"
  | "rate_limited";

/** The entitlement fields `decide` needs. */
export type EntitlementSnapshot = Pick<
  EntitlementRow,
  | "id"
  | "kind"
  | "creditsNow"
  | "creditsCheck"
  | "requestsUsed"
  | "periodStart"
  | "cityCode"
  | "startsAt"
  | "activatedAt"
  | "expiresAt"
  | "revokedAt"
>;

/**
 * What an actor can spend. An anonymous actor has only `anonCredit` (true while its
 * session is unused and unmerged) and no entitlements; a user never has `anonCredit`
 * (the redemption merge already settled it against the free credits).
 */
export type QuotaState = {
  anonCredit: boolean;
  entitlements: EntitlementSnapshot[];
};

export type QuotaRefused = {
  ok: false;
  reason: QuotaRefusal;
  passCity?: CityCode;
};

export type Decision =
  | { ok: true; source: GrantSource; entitlementId: string | null }
  | QuotaRefused;

export type ReserveResult =
  | { ok: true; requestId: string; tripId: string; source: GrantSource }
  | QuotaRefused;

export type QuotaDeps = {
  db: Db;
  now: () => Date;
  /** Injected (Task 6 wires the real one); read once per reservation. */
  budgetLevel: () => Promise<BudgetLevel>;
  /** Overrides `BETA.endsAt` (tests). Undefined → `BETA.endsAt`. */
  betaEndsAt?: Date | null;
};

/** Fields stored on the request when it is settled. Omitted fields stay unchanged. */
export type RequestRecord = {
  /** Never coordinates. */
  inputSummary?: unknown;
  result?: unknown;
  promptVersion?: string | null;
  model?: string | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  aiCostEur?: number | null;
  placesCostEur?: number | null;
  latencyMs?: number | null;
};
