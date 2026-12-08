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

/**
 * Thresholds as percent of the ceiling: 50 / 80 / 100 / 120. Compared as
 * `spent * 100 >= ceiling * pct` to stay clear of float multiplication noise.
 */
export function levelFor(spentEur: number, ceilingEur: number): BudgetLevel {
  const spent = spentEur * 100;
  if (spent >= ceilingEur * 120) return "all_paused";
  if (spent >= ceilingEur * 100) return "free_paused";
  if (spent >= ceilingEur * 80) return "warn80";
  if (spent >= ceilingEur * 50) return "warn50";
  return "ok";
}
