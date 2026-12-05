import type {
  WaitlistCity,
  WaitlistLocale,
  WaitlistTravelParty,
} from "@/server/db/schema";

/** Raw form input. Optional answers arrive as untrusted strings and are sanitized. */
export type SubscribeInput = {
  email: string;
  locale: WaitlistLocale;
  nextCity?: string;
  travelParty?: string;
  consent: boolean;
  /** Hidden field: humans leave it empty. */
  honeypot?: string;
  /** HMAC of the client IP (computed by the caller); the service never sees a raw IP. */
  ipHash?: string;
};

export type SubscribeResult =
  | { ok: true }
  | { ok: false; error: "invalid_email" | "consent_required" | "rate_limited" };

export type ConfirmResult =
  "confirmed" | "already_confirmed" | "expired" | "invalid";

export type UnsubscribeResult = "unsubscribed" | "invalid";

/** Implemented by the email module (Task 10). */
export type Mailer = {
  sendConfirmation(args: {
    to: string;
    locale: WaitlistLocale;
    confirmUrl: string;
    unsubscribeUrl: string;
  }): Promise<void>;
};

export type ClaimSendInput = {
  email: string;
  locale: WaitlistLocale;
  nextCity: WaitlistCity | null;
  travelParty: WaitlistTravelParty | null;
  tokenHash: string;
  tokenExpiresAt: Date;
  consentTextVersion: string;
  ipHash: string | null;
  now: Date;
  /** A previous send at or before this instant no longer blocks a resend. */
  cooldownCutoff: Date;
  /** A send window that started at or before this instant has expired. */
  windowCutoff: Date;
  maxSendsPerWindow: number;
};

export type TokenStatus = "already_confirmed" | "expired" | "invalid";

/**
 * Persistence for the waitlist. Every write is a single atomic SQL statement:
 * production uses the Neon HTTP driver, which has no interactive transactions.
 */
export type WaitlistRepository = {
  /**
   * Inserts a pending row, or refreshes an existing pending row with a new token,
   * only if a confirmation email may be sent now (not confirmed, cooldown passed,
   * send cap not reached). Returns true when this caller won the right to send.
   */
  claimSend(input: ClaimSendInput): Promise<boolean>;
  /**
   * Confirms the pending, unexpired row holding this token hash and lifts any
   * suppression for its email. Returns the confirmed email, or null.
   */
  confirmByTokenHash(tokenHash: string, now: Date): Promise<string | null>;
  /** Explains why a token could not be confirmed (read-only). */
  tokenStatus(tokenHash: string, now: Date): Promise<TokenStatus>;
  /** Deletes the row and stores sha256(email) as a suppression. True if a row was deleted. */
  unsubscribeByTokenHash(tokenHash: string): Promise<boolean>;
  /** Deletes unconfirmed rows created before the cutoff; returns how many. */
  deleteUnconfirmedCreatedBefore(cutoff: Date): Promise<number>;
};

export type Deps = {
  repo: WaitlistRepository;
  mailer: Mailer;
  now: () => Date;
  /** Resolves false when the key is over its limit (Task 11 provides Upstash). */
  rateLimit: (key: string) => Promise<boolean>;
  /** Keyed hash (HMAC) of a normalized email, used for its rate-limit key. */
  emailKey: (email: string) => string;
  /** Site origin, e.g. https://example.com (trailing slashes are stripped). */
  baseUrl: string;
};
