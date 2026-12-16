import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_DAYS,
  consentCookieString,
  parseConsent,
  readConsentValue,
  serializeConsent,
  type Consent,
} from "@/lib/consent";

const posthogMock = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
  reset: vi.fn(),
  has_opted_out_capturing: vi.fn(() => false),
}));
vi.mock("posthog-js", () => ({ default: posthogMock }));

const consent: Consent = {
  v: 1,
  analytics: true,
  decidedAt: "2026-12-06T10:00:00.000Z",
};

describe("consent cookie", () => {
  it("uses the agreed name and a six-month lifetime", () => {
    expect(CONSENT_COOKIE).toBe("ts_consent");
    expect(CONSENT_MAX_AGE_DAYS).toBe(182);
  });

  it("round-trips through serialize and parse", () => {
    expect(parseConsent(serializeConsent(consent))).toEqual(consent);
    const rejected = { ...consent, analytics: false };
    expect(parseConsent(serializeConsent(rejected))).toEqual(rejected);
  });

  it("drops unknown keys", () => {
    const raw = encodeURIComponent(JSON.stringify({ ...consent, extra: "x" }));
    expect(parseConsent(raw)).toEqual(consent);
  });

  it("produces a cookie-safe value", () => {
    expect(serializeConsent(consent)).toMatch(/^[A-Za-z0-9%._~!*'()-]+$/);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["not JSON", "hello"],
    ["broken encoding", "%E0%A4%A"],
    ["JSON but not an object", encodeURIComponent("42")],
    [
      "another version",
      encodeURIComponent(JSON.stringify({ ...consent, v: 2 })),
    ],
    [
      "analytics not a boolean",
      encodeURIComponent(JSON.stringify({ ...consent, analytics: "yes" })),
    ],
    [
      "no decision date",
      encodeURIComponent(JSON.stringify({ v: 1, analytics: true })),
    ],
    ["JSON null", encodeURIComponent("null")],
    ...[
      "yesterday",
      "2026-12-06",
      "2026-13-06T10:00:00Z",
      "2026-02-30T10:00:00Z",
    ].map((decidedAt): [string, string] => [
      `decision date of ${decidedAt}`,
      encodeURIComponent(JSON.stringify({ ...consent, decidedAt })),
    ]),
  ])("returns null for a %s value", (_label, raw) => {
    expect(parseConsent(raw)).toBeNull();
  });

  it("reads its value out of a document.cookie string", () => {
    const value = serializeConsent(consent);
    expect(
      readConsentValue(`NEXT_LOCALE=it; ${CONSENT_COOKIE}=${value}; other=1`),
    ).toBe(value);
    expect(readConsentValue("NEXT_LOCALE=it")).toBeUndefined();
    expect(readConsentValue("")).toBeUndefined();
  });

  it("builds the cookie with path, SameSite, max-age and Secure on https", () => {
    const https = consentCookieString(consent, { secure: true });
    expect(https).toContain(`${CONSENT_COOKIE}=${serializeConsent(consent)}`);
    expect(https).toContain("Path=/");
    expect(https).toContain("SameSite=Lax");
    expect(https).toContain(`Max-Age=${182 * 24 * 60 * 60}`);
    expect(https).toContain("Secure");
    expect(consentCookieString(consent, { secure: false })).not.toContain(
      "Secure",
    );
  });
});

describe("analytics", () => {
  beforeEach(() => {
    vi.resetModules();
    for (const fn of Object.values(posthogMock)) fn.mockReset();
    posthogMock.has_opted_out_capturing.mockReturnValue(false);
  });

  const config = { key: "phc_test", host: "https://eu.i.posthog.com" };

  it("track before any consent never calls the client", async () => {
    const { track } = await import("@/lib/analytics");
    track("landing_viewed");
    track("cta_clicked", { location: "hero" });
    await Promise.resolve();
    expect(posthogMock.init).not.toHaveBeenCalled();
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });

  it("sends an event fired before the consent is read only once it says yes", async () => {
    const { applyConsent, track } = await import("@/lib/analytics");
    track("landing_viewed");
    expect(posthogMock.capture).not.toHaveBeenCalled();
    await applyConsent(consent, config);
    expect(posthogMock.capture).toHaveBeenCalledWith(
      "landing_viewed",
      undefined,
    );
  });

  it("drops events fired before the consent is read when there is none", async () => {
    const { applyConsent, track } = await import("@/lib/analytics");
    track("landing_viewed");
    await applyConsent(null, config);
    // A later acceptance on the same page must not replay them.
    await applyConsent(consent, config);
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });

  it("does not load PostHog after a rejection", async () => {
    const { applyConsent, track } = await import("@/lib/analytics");
    await applyConsent({ ...consent, analytics: false }, config);
    track("landing_viewed");
    expect(posthogMock.init).not.toHaveBeenCalled();
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });

  it("stays a no-op after consent when no key is configured", async () => {
    const { applyConsent, track } = await import("@/lib/analytics");
    await applyConsent(consent, { key: undefined, host: config.host });
    track("landing_viewed");
    expect(posthogMock.init).not.toHaveBeenCalled();
    expect(posthogMock.capture).not.toHaveBeenCalled();
  });

  it("initialises PostHog privately after consent, then captures", async () => {
    const { applyConsent, track } = await import("@/lib/analytics");
    await applyConsent(consent, config);
    expect(posthogMock.init).toHaveBeenCalledTimes(1);
    const [key, options] = posthogMock.init.mock.calls[0]!;
    expect(key).toBe("phc_test");
    expect(options).toMatchObject({
      api_host: "https://eu.i.posthog.com",
      autocapture: false,
      capture_pageview: false,
      disable_session_recording: true,
      advanced_disable_flags: true,
      mask_personal_data_properties: true,
      custom_personal_data_properties: ["token"],
      opt_out_persistence_by_default: true,
      enable_heatmaps: false,
      capture_dead_clicks: false,
      capture_exceptions: false,
      capture_performance: false,
      rageclick: false,
    });
    expect(typeof options.before_send).toBe("function");

    track("waitlist_submitted", { locale: "it", has_city: true });
    expect(posthogMock.capture).toHaveBeenCalledWith("waitlist_submitted", {
      locale: "it",
      has_city: true,
    });
  });

  it("stops capturing and forgets the visitor when consent is revoked", async () => {
    const { applyConsent, track } = await import("@/lib/analytics");
    await applyConsent(consent, config);
    await applyConsent({ ...consent, analytics: false }, config);
    expect(posthogMock.opt_out_capturing).toHaveBeenCalled();
    expect(posthogMock.reset).toHaveBeenCalled();
    track("landing_viewed");
    expect(posthogMock.capture).not.toHaveBeenCalled();

    // Accepting again opts back in without a second init.
    await applyConsent(consent, config);
    expect(posthogMock.init).toHaveBeenCalledTimes(1);
    expect(posthogMock.opt_in_capturing).toHaveBeenCalledWith({
      captureEventName: false,
    });
    track("landing_viewed");
    expect(posthogMock.capture).toHaveBeenCalledTimes(1);
  });

  it("drops a revocation the SDK stored on an earlier visit when accepting", async () => {
    posthogMock.has_opted_out_capturing.mockReturnValue(true);
    const { applyConsent } = await import("@/lib/analytics");
    await applyConsent(consent, config);
    expect(posthogMock.opt_in_capturing).toHaveBeenCalled();
  });

  it("does not capture if consent is withdrawn while PostHog loads", async () => {
    const { applyConsent, track } = await import("@/lib/analytics");
    const pending = applyConsent(consent, config);
    await applyConsent({ ...consent, analytics: false }, config);
    await pending;
    track("landing_viewed");
    expect(posthogMock.capture).not.toHaveBeenCalled();
    expect(posthogMock.opt_out_capturing).toHaveBeenCalled();
  });

  it("strips the token query parameter from URL properties", async () => {
    const { stripTokens } = await import("@/lib/analytics");
    const event = {
      uuid: "u",
      event: "waitlist_confirmed",
      properties: {
        $current_url:
          "https://example.com/it/waitlist/confirm?token=SECRET&utm_source=mail",
        $referrer: "https://example.com/en/waitlist/unsubscribe?token=SECRET",
        $pathname: "/it/waitlist/confirm",
        locale: "it",
      },
      $set_once: {
        $initial_current_url: "https://example.com/en?token=SECRET#x",
      },
    };
    const out = stripTokens(event as never);
    expect(JSON.stringify(out)).not.toContain("SECRET");
    expect(out?.properties.$current_url).toBe(
      "https://example.com/it/waitlist/confirm?utm_source=mail",
    );
    expect(out?.properties.$referrer).toBe(
      "https://example.com/en/waitlist/unsubscribe",
    );
    expect(out?.properties.locale).toBe("it");
  });

  it("strips the token from nested objects, arrays and URL keys", async () => {
    const { stripTokens } = await import("@/lib/analytics");
    const url = "https://example.com/en/waitlist/confirm?token=SECRET";
    const event = {
      uuid: "u",
      event: "$heatmap",
      properties: {
        $heatmap_data: { [url]: [{ x: 1, y: 2, target_fixed: false }] },
        nested: { deep: { list: [url, { again: `${url}&a=1` }] } },
        count: 3,
        flag: true,
      },
    };
    const out = stripTokens(event as never);
    expect(JSON.stringify(out)).not.toContain("SECRET");
    expect(out?.properties.count).toBe(3);
    expect(out?.properties.flag).toBe(true);
    expect(
      (out?.properties.nested as { deep: { list: unknown[] } }).deep.list[0],
    ).toBe("https://example.com/en/waitlist/confirm");
  });
});
