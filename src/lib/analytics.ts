// Consent-gated product analytics (PostHog EU). posthog-js is loaded with a
// dynamic import only after the visitor accepts analytics and a key is
// configured; until then `track` is a no-op and no request leaves the browser.
import type { CaptureResult, PostHog } from "posthog-js";
import type { Consent } from "@/lib/consent";

export type AnalyticsEvent =
  | "landing_viewed"
  | "waitlist_submitted"
  | "waitlist_confirmed"
  | "cta_clicked"
  | "locale_switched"
  | "pricing_viewed"
  | "faq_opened";

// Only non-personal values: never an email or free text typed by the visitor.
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

export function track(event: AnalyticsEvent, props?: AnalyticsProps): void {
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

function stripRecord<T>(record: T): T {
  if (!record || typeof record !== "object") return record;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    out[key] = typeof value === "string" ? stripTokenFromUrl(value) : value;
  }
  return out as T;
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

async function load(key: string, host: string): Promise<PostHog> {
  const { default: posthog } = await import("posthog-js");
  posthog.init(key, {
    api_host: host,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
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
  if (posthog.has_opted_out_capturing()) posthog.opt_in_capturing();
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
    if (!enabled) client.opt_in_capturing();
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
