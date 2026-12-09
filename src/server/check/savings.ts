import type { Verdict } from "./schema";

/**
 * "€ potentially saved" (PRODUCT_SPEC §10): only on yellow/red verdicts, the sum over
 * items of max(0, asked − top of the typical range), in EUR, rounded to the nearest
 * 0.5 €. Computed here, never by the AI.
 */
export function potentialSavings(
  verdict: Verdict,
  items: readonly { asked: number; range: readonly [number, number] }[],
): number {
  if (verdict === "green") return 0;
  const total = items.reduce(
    (sum, { asked, range }) => sum + Math.max(0, asked - range[1]),
    0,
  );
  // Round in cents first so float noise (3.25 stored as 3.2499…) cannot flip a half step.
  const cents = Math.round(total * 100);
  return Math.round(cents / 50) / 2;
}
