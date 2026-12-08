import "server-only";
import { currentLevel } from "@/server/budget/service";
import { getDb } from "@/server/db/client";
import type { QuotaDeps } from "./types";

/**
 * Production wiring of the quota engine: the database, the wall clock and the real
 * budget gate (`currentLevel`), read once per reservation before anything is spent.
 */
export async function getQuotaDeps(): Promise<QuotaDeps> {
  const db = await getDb();
  return {
    db,
    now: () => new Date(),
    budgetLevel: () => currentLevel(new Date(), db),
  };
}
