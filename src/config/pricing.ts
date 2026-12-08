// MVP prices (D9, D17, D18), VAT-inclusive EUR, in cents.
export const PRICES = {
  tripPass: { cents: 499, hours: 72 },
  checkPack: { cents: 299, scans: 5 },
  annual: { cents: 3900 },
  groupPass: { cents: 1299, people: 8, availableWithVote: true },
} as const;

// Free tier (D9b): 3 Now + 3 Check per person, the first without an account.
export const FREE_TIER = { now: 3, check: 3, anonymousFirst: 1 } as const;

// Fair-use caps on paid entitlements: requests per Trip Pass, requests per month on Annual.
export const FAIR_USE = {
  tripPassRequests: 40,
  annualRequestsPerMonth: 60,
} as const;
