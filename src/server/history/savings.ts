import type { RequestKind } from "@/server/db/schema";
import { NOW_MINUTES_SAVED_PER_GO } from "@/server/now/schema";

export type SavingsRow = {
  kind: RequestKind;
  goAt: Date | null;
  savedEur: number | null;
};

export type SavingsTotals = { minutes: number; euros: number };

/**
 * The savings counters (PRODUCT_SPEC §6, explained on the public "how we calculate
 * this" page): `NOW_MINUTES_SAVED_PER_GO` minutes for each Now request with a Go (a
 * request counts once, however often Go was pressed), plus the sum of the "€ potentially
 * saved" of the Check requests (computed by server code at verdict time, 0 on green).
 * Pure: callers pass completed requests only.
 */
export function savingsTotals(rows: readonly SavingsRow[]): SavingsTotals {
  let goes = 0;
  let cents = 0;
  for (const row of rows) {
    if (row.kind === "now" && row.goAt !== null) goes += 1;
    if (row.kind === "check" && row.savedEur !== null) {
      // Sum in cents so 0.1 + 0.2 stays 0.3.
      cents += Math.round(row.savedEur * 100);
    }
  }
  return { minutes: goes * NOW_MINUTES_SAVED_PER_GO, euros: cents / 100 };
}
