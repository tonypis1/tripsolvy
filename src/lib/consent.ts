// Cookie consent: the pure cookie format (shared with tests) plus a tiny
// client-side store. Nothing here touches `document` at import time, so the
// module is safe to import from server-rendered client components and tests.
import "@/lib/zod-browser";
import { z } from "zod";

export const CONSENT_COOKIE = "ts_consent";
export const CONSENT_MAX_AGE_DAYS = 182;

export type Consent = { v: 1; analytics: boolean; decidedAt: string };

const consentSchema = z.object({
  v: z.literal(1),
  analytics: z.boolean(),
  decidedAt: z.iso.datetime(),
});

export function serializeConsent(c: Consent): string {
  return encodeURIComponent(
    JSON.stringify({ v: c.v, analytics: c.analytics, decidedAt: c.decidedAt }),
  );
}

export function parseConsent(raw: string | undefined): Consent | null {
  if (!raw) return null;
  try {
    const result = consentSchema.safeParse(JSON.parse(decodeURIComponent(raw)));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** The raw ts_consent value inside a `document.cookie` string. */
export function readConsentValue(cookieHeader: string): string | undefined {
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === CONSENT_COOKIE) return rest.join("=");
  }
  return undefined;
}

export function consentCookieString(
  c: Consent,
  { secure }: { secure: boolean },
): string {
  const maxAge = CONSENT_MAX_AGE_DAYS * 24 * 60 * 60;
  return [
    `${CONSENT_COOKIE}=${serializeConsent(c)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

// --- Client store (browser only) -------------------------------------------

const CHANGE_EVENT = "ts-consent-change";

/** Raw cookie value ("" when unset): a stable string for useSyncExternalStore. */
export function readConsentSnapshot(): string {
  return readConsentValue(document.cookie) ?? "";
}

export function subscribeConsent(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

export function saveConsent(analytics: boolean): Consent {
  const consent: Consent = {
    v: 1,
    analytics,
    decidedAt: new Date().toISOString(),
  };
  document.cookie = consentCookieString(consent, {
    secure: window.location.protocol === "https:",
  });
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return consent;
}
