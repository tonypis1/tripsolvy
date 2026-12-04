// Formats a EUR amount in cents for the UI locale. Whole euros drop the
// decimals: 499 -> "€4.99" / "4,99 €", 3900 -> "€39" / "39 €".
export function formatPrice(cents: number, locale: "en" | "it"): string {
  const digits = cents % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat(locale === "it" ? "it-IT" : "en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100);
}
