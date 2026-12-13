// Closed-beta limits. `endsAt` is an ISO timestamp the founder sets before launch;
// null means the beta has no end date yet.
export const BETA = {
  // 31 January 2027, 23:59:59 in Italy (CET, UTC+1). Chosen by the founder on 2026-12-13.
  endsAt: "2027-01-31T22:59:59.000Z" as string | null,
  maxTestPurchasesPerUser: 3,
  maxActiveTripPasses: 1,
} as const;
