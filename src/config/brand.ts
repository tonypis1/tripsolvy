// The last characters of the name that the wordmark shows in the accent colour.
const WORDMARK_ACCENT_LENGTH = 5;

const name = "TripSolvy";

export const brand = {
  name,
  wordmark: {
    lead: name.slice(0, -WORDMARK_ACCENT_LENGTH),
    accent: name.slice(-WORDMARK_ACCENT_LENGTH),
  },
  // Placeholder until the legal entity exists (decision D7).
  legalName: "TripSolvy (legal entity to be defined)",
  domains: {
    primary: "tripsolvy.com",
    secondary: "tripsolvy.app",
  },
  supportEmail: "infots@tripsolvy.com",
} as const;
