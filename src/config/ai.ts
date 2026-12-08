// AI settings shared by the Check and Now services.
export const AI_CONFIG = {
  checkModel: "claude-opus-5-5",
  nowModel: "claude-opus-5-5",
  checkEffort: "medium",
  nowEffort: "low",
  // EUR per 1 USD. ECB euro foreign exchange reference rate of 2026-12-08 is
  // 1.0846 USD per EUR (https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml),
  // i.e. 0.9220 EUR per USD; rounded UP to 0.93 so the budget never under-counts.
  // Re-check when the ceiling is reviewed; a change is a code change with a new date.
  usdToEur: 0.93,
} as const;
