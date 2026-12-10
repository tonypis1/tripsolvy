// AI settings shared by the Check and Now services.
export const AI_CONFIG = {
  // Haiku chosen for the closed beta after the 2026-12-09 eval: same pass rate as Opus
  // (30/30) at about 1/30 of the cost per Check. Re-run the eval with real photos.
  checkModel: "claude-haiku-5-5",
  // Haiku chosen for Now after the 2026-12-10 eval (D43): 146/150 vs Opus 148/150,
  // both 30/30, at about 1/37 of the cost. Watch the reply language in the beta.
  nowModel: "claude-haiku-5-5",
  checkEffort: "medium",
  nowEffort: "low",
  // EUR per 1 USD. ECB euro foreign exchange reference rate of 2026-12-08 is
  // 1.0846 USD per EUR (https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml),
  // i.e. 0.9220 EUR per USD; rounded UP to 0.93 so the budget never under-counts.
  // Re-check when the ceiling is reviewed; a change is a code change with a new date.
  usdToEur: 0.93,
} as const;
