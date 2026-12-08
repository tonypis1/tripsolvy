// Monthly AI/Places budget level, computed from spend against the ceiling.
export type BudgetLevel =
  "ok" | "warn50" | "warn80" | "free_paused" | "all_paused";

/** Levels in increasing severity; the index is the rank used for "advance only upwards". */
export const BUDGET_LEVELS: readonly BudgetLevel[] = [
  "ok",
  "warn50",
  "warn80",
  "free_paused",
  "all_paused",
];

export function levelRank(level: BudgetLevel): number {
  return BUDGET_LEVELS.indexOf(level);
}

// Amounts are compared in integer units of 0.00001 EUR (the scale of
// budget_state.spent_eur), so a spend of exactly 50 / 80 / 100 / 120 % of the ceiling
// reaches that level with no float noise (64.24 * 100 < 80.3 * 80 in floats).
const UNITS = 100_000;

/**
 * Thresholds as percent of the ceiling: 50 / 80 / 100 / 120. The gate and the alerts
 * use the SQL twin in budget/service.ts (numeric arithmetic); this pure version gives
 * the same answer for any stored amount and is for display and tests.
 */
export function levelFor(spentEur: number, ceilingEur: number): BudgetLevel {
  const spent = Math.round(spentEur * UNITS) * 100;
  const ceiling = Math.round(ceilingEur * UNITS);
  if (spent >= ceiling * 120) return "all_paused";
  if (spent >= ceiling * 100) return "free_paused";
  if (spent >= ceiling * 80) return "warn80";
  if (spent >= ceiling * 50) return "warn50";
  return "ok";
}
