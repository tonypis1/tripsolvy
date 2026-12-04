// Shapes shared by the waitlist server actions and their client forms.

export type JoinValues = {
  email: string;
  nextCity: string;
  travelParty: string;
  consent: boolean;
};

export type JoinState =
  | { status: "idle" }
  | { status: "success" }
  | {
      status: "error";
      errors?: { email?: "invalid"; consent?: "required" };
      formError?: "rate_limited" | "server";
      values: JoinValues;
    };

export type LeaveState = {
  status: "idle" | "unsubscribed" | "invalid" | "error";
};

/** Form field names (the honeypot has a plausible name bots like to fill). */
export const FIELDS = {
  locale: "locale",
  email: "email",
  nextCity: "nextCity",
  travelParty: "travelParty",
  consent: "consent",
  honeypot: "website",
  token: "token",
} as const;
