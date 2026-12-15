// Cookie consent: the pure cookie format (shared with tests) plus a tiny
// client-side store. Nothing here touches `document` at import time, so the
// module is safe to import from server-rendered client components and tests.
// No Zod here: this module is on every public page, and Zod is 31 KB of script.

export const CONSENT_COOKIE = "ts_consent";
export const CONSENT_MAX_AGE_DAYS = 182;

export type Consent = { v: 1; analytics: boolean; decidedAt: string };

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function isIsoDateTime(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_UTC.test(value)) return false;
  const time = Date.parse(value);
  // Date.parse rolls 30 February over to March: the date part must survive.
  return (
    !Number.isNaN(time) &&
    new Date(time).toISOString().slice(0, 10) === value.slice(0, 10)
  );
}

/** The consent in a decoded cookie, without any unknown key, or null. */
function toConsent(value: unknown): Consent | null {
  if (typeof value !== "object" || value === null) return null;
  const { v, analytics, decidedAt } = value as Record<string, unknown>;
  if (v !== 1 || typeof analytics !== "boolean" || !isIsoDateTime(decidedAt)) {
    return null;
  }
  return { v, analytics, decidedAt };
}

export function serializeConsent(c: Consent): string {
  return encodeURIComponent(
    JSON.stringify({ v: c.v, analytics: c.analytics, decidedAt: c.decidedAt }),
  );
}

export function parseConsent(raw: string | undefined): Consent | null {
  if (!raw) return null;
  try {
    return toConsent(JSON.parse(decodeURIComponent(raw)));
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
