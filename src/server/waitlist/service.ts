// Waitlist domain logic (double opt-in). Pure apart from the injected dependencies:
// storage, mailer, clock and rate limiter. Never log emails or tokens.
import {
  WAITLIST_CITIES,
  WAITLIST_LOCALES,
  WAITLIST_TRAVEL_PARTIES,
} from "@/server/db/schema";
import { parseEmail, pickAllowed } from "./normalize";
import { hashToken, isWellFormedToken, newToken } from "./tokens";
import type {
  ConfirmResult,
  Deps,
  SubscribeInput,
  SubscribeResult,
  UnsubscribeResult,
} from "./types";

export const WAITLIST_RULES = {
  tokenTtlHours: 48,
  resendCooldownMinutes: 10,
  maxSendsPer24h: 3,
  purgeUnconfirmedAfterDays: 7,
} as const;

/** Bump whenever the consent checkbox text or privacy summary in messages/*.json changes. */
export const CONSENT_TEXT_VERSION = "2026-12-04";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const minus = (date: Date, ms: number) => new Date(date.getTime() - ms);

export async function subscribe(
  input: SubscribeInput,
  deps: Deps,
): Promise<SubscribeResult> {
  // Bots fill the hidden field: pretend success, store and send nothing.
  if (input.honeypot?.trim()) return { ok: true };

  const email = parseEmail(input.email);
  if (!email) return { ok: false, error: "invalid_email" };
  if (input.consent !== true) return { ok: false, error: "consent_required" };

  // Keyed hash (HMAC): the limiter is a third party, and a plain sha256 of an
  // address can be recomputed by anyone who guesses the address.
  // IP first: checks stop at the first refusal, so a refused IP does not use up
  // the email quota.
  const keys = input.ipHash ? [`ip:${input.ipHash}`] : [];
  keys.push(`email:${deps.emailKey(email)}`);
  for (const key of keys) {
    if (!(await deps.rateLimit(key)))
      return { ok: false, error: "rate_limited" };
  }

  const now = deps.now();
  const locale = pickAllowed(WAITLIST_LOCALES, input.locale) ?? "en";
  const { token, tokenHash } = newToken();

  // One atomic upsert decides whether an email goes out (new address, or pending
  // address past the cooldown and under the 24 h cap). Already-confirmed and
  // throttled addresses get the same answer, so membership is never revealed.
  const shouldSend = await deps.repo.claimSend({
    email,
    locale,
    nextCity: pickAllowed(WAITLIST_CITIES, input.nextCity),
    travelParty: pickAllowed(WAITLIST_TRAVEL_PARTIES, input.travelParty),
    tokenHash,
    tokenExpiresAt: new Date(
      now.getTime() + WAITLIST_RULES.tokenTtlHours * HOUR_MS,
    ),
    consentTextVersion: CONSENT_TEXT_VERSION,
    ipHash: input.ipHash ?? null,
    now,
    cooldownCutoff: minus(
      now,
      WAITLIST_RULES.resendCooldownMinutes * MINUTE_MS,
    ),
    windowCutoff: minus(now, DAY_MS),
    maxSendsPerWindow: WAITLIST_RULES.maxSendsPer24h,
  });

  if (shouldSend) {
    // One token serves both links; a newer email replaces it.
    const query = `token=${encodeURIComponent(token)}`;
    const base = `${deps.baseUrl.replace(/\/+$/, "")}/${locale}/waitlist`;
    await deps.mailer.sendConfirmation({
      to: email,
      locale,
      confirmUrl: `${base}/confirm?${query}`,
      unsubscribeUrl: `${base}/unsubscribe?${query}`,
    });
  }

  return { ok: true };
}

export async function confirm(
  token: string,
  deps: Deps,
): Promise<ConfirmResult> {
  if (!isWellFormedToken(token)) return "invalid";
  const tokenHash = hashToken(token);
  const now = deps.now();

  const confirmed = await deps.repo.confirmByTokenHash(tokenHash, now);
  if (confirmed) return "confirmed";
  return deps.repo.tokenStatus(tokenHash, now);
}

export async function unsubscribe(
  token: string,
  deps: Deps,
): Promise<UnsubscribeResult> {
  if (!isWellFormedToken(token)) return "invalid";
  const deleted = await deps.repo.unsubscribeByTokenHash(hashToken(token));
  return deleted ? "unsubscribed" : "invalid";
}

export async function purgeUnconfirmed(
  deps: Pick<Deps, "repo" | "now">,
): Promise<number> {
  const cutoff = minus(
    deps.now(),
    WAITLIST_RULES.purgeUnconfirmedAfterDays * DAY_MS,
  );
  return deps.repo.deleteUnconfirmedCreatedBefore(cutoff);
}
