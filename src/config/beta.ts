// Closed-beta limits. `endsAt` is an ISO timestamp the founder sets before launch;
// null means the beta has no end date yet.
export const BETA = {
  endsAt: null as string | null,
  maxTestPurchasesPerUser: 3,
  maxActiveTripPasses: 1,
} as const;
