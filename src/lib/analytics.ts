// Consent-gated product analytics (PostHog EU). posthog-js is loaded with a
// dynamic import only after the visitor accepts analytics and a key is
// configured; until then `track` is a no-op and no request leaves the browser.
import type { CaptureResult, PostHog } from "posthog-js";
import type { Consent } from "@/lib/consent";

type Empty = Record<string, never>;
type Service = "now" | "check";
type ProductKey = "trip_pass" | "check_pack" | "annual";
type CityCode = import("@/config/cities").CityCode;
type ErrorType =
  | import("@/components/check/CheckErrors").CheckErrorKey
  | import("@/components/now/NowForm").NowErrorKey;

/**
 * Every event and the only properties it may carry (Task 22). Values are enums,
 * numbers or booleans, plus the city code: never a name, an email, a place id,
 * coordinates or text the visitor typed. The compiler rejects any other key.
 */
export type AnalyticsEventProps = {
  landing_viewed: Empty;
  waitlist_submitted: {
    locale: string;
    has_city?: boolean;
    has_party?: boolean;
  };
  waitlist_confirmed: Empty;
  /** A fixed location id from a data-track-cta attribute. */
  cta_clicked: { location: string };
  /** A fixed FAQ entry id. */
  faq_opened: { id: string };
  locale_switched: { to: string };
  pricing_viewed: Empty;
  signup_completed: Empty;
  now_requested: Empty;
  now_proposal_shown: { city?: CityCode; options: number };
  /** Which card the spin brought up (1 = the first spin). */
  now_spin: { index: number };
  now_go: { option: "primary" | "spin" | "plan_b" };
  check_requested: { city: CityCode };
  check_verdict_shown: {
    colour: import("@/server/check/schema").Verdict;
    confidence: import("@/server/check/schema").Confidence;
    beta: boolean;
  };
  check_card_shared: Empty;
  paywall_shown: {
    reason: "no_credit" | "pass_other_city" | "sign_up";
    service?: Service;
  };
  checkout_started: { product: ProductKey };
  /** Beta purchases are Stripe test-mode only. */
  purchase_completed: { product: ProductKey; test: true };
  pass_expired: Empty;
  error_shown: { type: ErrorType; service?: Service };
};

export type AnalyticsEvent = keyof AnalyticsEventProps;
export type AnalyticsPropsFor<E extends AnalyticsEvent> =
  AnalyticsEventProps[E];

/** The same allow-list at runtime: what a reviewer reads, and what the tests check. */
export const ANALYTICS_PROP_KEYS = {
  landing_viewed: [],
  waitlist_submitted: ["locale", "has_city", "has_party"],
  waitlist_confirmed: [],
  cta_clicked: ["location"],
  faq_opened: ["id"],
  locale_switched: ["to"],
  pricing_viewed: [],
  signup_completed: [],
  now_requested: [],
  now_proposal_shown: ["city", "options"],
  now_spin: ["index"],
  now_go: ["option"],
  check_requested: ["city"],
  check_verdict_shown: ["colour", "confidence", "beta"],
  check_card_shared: [],
  paywall_shown: ["reason", "service"],
  checkout_started: ["product"],
  purchase_completed: ["product", "test"],
  pass_expired: [],
  error_shown: ["type", "service"],
} as const satisfies {
  [E in AnalyticsEvent]: readonly Exclude<
    keyof AnalyticsEventProps[E],
    symbol
  >[];
};

// The wire shape: only non-personal values.
export type AnalyticsProps = Record<string, string | number | boolean>;

export type AnalyticsConfig = { key: string | undefined; host: string };

let client: PostHog | null = null;
let loading: Promise<PostHog> | null = null;
let enabled = false;
// The latest consent decision, checked again once a pending load finishes.
let desired = false;
// False until the stored consent has been read once (right after hydration).
let decided = false;

// Events fired before the consent is read (a page's mount event runs before
// the provider's effect) or while the SDK loads. They are sent only if the
// visitor has consented, and dropped otherwise. Never sent without consent.
const MAX_QUEUE = 20;
let queue: [AnalyticsEvent, AnalyticsProps | undefined][] = [];

type PropsArg<E extends AnalyticsEvent> =
  Record<string, never> extends AnalyticsEventProps[E]
    ? [props?: AnalyticsEventProps[E]]
    : [props: AnalyticsEventProps[E]];

/** Sends one event, after consent only; the props are the event's allow-list. */
export function track<E extends AnalyticsEvent>(
  event: E,
  ...[props]: PropsArg<E>
): void {
  capture(event, props as AnalyticsProps | undefined);
}

/** For TrackView, whose event and props are checked where it is rendered. */
export function trackUnchecked(
  event: AnalyticsEvent,
  props?: AnalyticsProps,
): void {
  capture(event, props);
}

function capture(event: AnalyticsEvent, props?: AnalyticsProps): void {
  if (enabled && client) {
    client.capture(event, props);
  } else if ((!decided || desired) && queue.length < MAX_QUEUE) {
    queue.push([event, props]);
  }
}

function flush() {
  const pending = queue;
  queue = [];
  if (!enabled || !client) return;
  for (const [event, props] of pending) client.capture(event, props);
}

// Confirmation and unsubscribe links carry a `token` query parameter: it must
// never reach PostHog, whatever property the URL ends up in.
function stripTokenFromUrl(value: string): string {
  if (!/^https?:\/\//.test(value) || !value.includes("token=")) return value;
  try {
    const url = new URL(value);
    url.searchParams.delete("token");
    return url.toString();
  } catch {
    return value;
  }
}

// Walks nested objects and arrays: any string that is a URL with a `token`
// parameter is cleaned, wherever it sits in the payload.
function stripDeep(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return stripTokenFromUrl(value);
  if (!value || typeof value !== "object" || depth > 10) return value;
  if (Array.isArray(value)) return value.map((v) => stripDeep(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    // A URL used as an object key (e.g. $heatmap_data) is cleaned too.
    out[stripTokenFromUrl(key)] = stripDeep(v, depth + 1);
  }
  return out;
}

function stripRecord<T>(record: T): T {
  return stripDeep(record) as T;
}

export function stripTokens(event: CaptureResult | null): CaptureResult | null {
  if (!event) return event;
  return {
    ...event,
    properties: stripRecord(event.properties),
    $set: stripRecord(event.$set),
    $set_once: stripRecord(event.$set_once),
  };
}

// No `$opt_in` event: it is not in the documented event list.
const OPT_IN_OPTIONS = { captureEventName: false } as const;

async function load(key: string, host: string): Promise<PostHog> {
  const { default: posthog } = await import("posthog-js");
  posthog.init(key, {
    api_host: host,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
    // Everything below can otherwise be switched on from the PostHog project
    // settings (remote config); the privacy notices list a closed set of data.
    enable_heatmaps: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_performance: false,
    rageclick: false,
    // No /flags request: its body carries initial person properties (e.g.
    // $initial_current_url) that never pass through before_send.
    advanced_disable_flags: true,
    // Belt and braces for URLs the SDK stores itself (initial/session props):
    // the token query parameter is replaced with <MASKED> at the source.
    mask_personal_data_properties: true,
    custom_personal_data_properties: ["token"],
    before_send: stripTokens,
    // Opting out (consent withdrawn) also deletes the SDK's ph_<key>_posthog
    // cookie and local storage entry, as /cookies states. The opt-out record
    // (__ph_opt_in_out_<key>) and the tab-scoped session storage window id
    // stay (the latter until the tab closes).
    opt_out_persistence_by_default: true,
  });
  // A revocation on an earlier visit is persisted by the SDK; the visitor has
  // just accepted again, so that stored opt-out no longer applies.
  if (posthog.has_opted_out_capturing())
    posthog.opt_in_capturing(OPT_IN_OPTIONS);
  return posthog;
}

/** Called by AnalyticsProvider whenever the stored consent changes. */
export async function applyConsent(
  consent: Consent | null,
  config: AnalyticsConfig,
): Promise<void> {
  const wanted = consent?.analytics === true && Boolean(config.key);
  desired = wanted;
  decided = true;

  if (!wanted) {
    queue = [];
    if (enabled && client) {
      client.opt_out_capturing();
      client.reset();
    }
    enabled = false;
    return;
  }

  if (client) {
    if (!enabled) client.opt_in_capturing(OPT_IN_OPTIONS);
    enabled = true;
    flush();
    return;
  }

  loading ??= load(config.key!, config.host);
  const instance = await loading;
  client = instance;
  // Consent may have been withdrawn while the SDK was loading.
  if (desired) {
    enabled = true;
    flush();
  } else {
    instance.opt_out_capturing();
    instance.reset();
  }
}
