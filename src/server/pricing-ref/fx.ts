// ECB euro foreign exchange reference rates (units of currency per 1 EUR),
// published 2026-12-08:
// https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html
// Static on purpose: this converts a price printed on a menu into a rough EUR
// figure for a verdict estimate, so a few days of drift do not matter.
export const FX_RATE_DATE = "2026-12-08";

const PER_EUR: Record<string, number> = {
  EUR: 1,
  USD: 1.0846,
  GBP: 0.8349,
  CHF: 0.9278,
  DKK: 7.4739,
};

export function toEur(
  amount: number,
  currency: string,
): { eur: number; rateDate: string } | null {
  const rate = PER_EUR[currency.trim().toUpperCase()];
  if (rate === undefined || !Number.isFinite(amount)) return null;
  return { eur: amount / rate, rateDate: FX_RATE_DATE };
}
