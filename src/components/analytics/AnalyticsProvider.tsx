"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  applyConsent,
  track,
  trackUnchecked,
  type AnalyticsConfig,
  type AnalyticsEvent,
  type AnalyticsPropsFor,
} from "@/lib/analytics";
import {
  parseConsent,
  readConsentSnapshot,
  subscribeConsent,
} from "@/lib/consent";

const serverSnapshot = () => null;

type AnalyticsProviderProps = {
  postHogKey: AnalyticsConfig["key"];
  host: AnalyticsConfig["host"];
};

/**
 * Keeps PostHog in step with the stored consent (it only loads after an
 * explicit "analytics: yes") and turns two markup hooks into events, so
 * server components stay static:
 * - `data-track-cta="<location>"` on a link/button → cta_clicked { location }
 * - opening a FAQ <details id="faq-<id>"> → faq_opened { id }
 * Renders nothing. The PostHog key and host come from the server as props: reading
 * `publicEnv` here would ship its Zod schema to every page.
 */
export function AnalyticsProvider({
  postHogKey,
  host,
}: AnalyticsProviderProps) {
  const raw = useSyncExternalStore(
    subscribeConsent,
    readConsentSnapshot,
    serverSnapshot,
  );

  useEffect(() => {
    if (raw === null) return;
    void applyConsent(parseConsent(raw), { key: postHogKey, host });
  }, [raw, postHogKey, host]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const cta = event.target.closest<HTMLElement>("[data-track-cta]");
      const location = cta?.dataset.trackCta;
      if (location) track("cta_clicked", { location });
    }
    // `toggle` does not bubble: listen in the capture phase.
    function onToggle(event: Event) {
      const target = event.target;
      if (
        target instanceof HTMLDetailsElement &&
        target.open &&
        target.id.startsWith("faq-")
      ) {
        track("faq_opened", { id: target.id.slice(4) });
      }
    }
    document.addEventListener("click", onClick);
    document.addEventListener("toggle", onToggle, true);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("toggle", onToggle, true);
    };
  }, []);

  return null;
}

/** Fires one event when mounted: a tiny client island for server pages. */
export function TrackView<E extends AnalyticsEvent>({
  event,
  props,
}: {
  event: E;
  props?: AnalyticsPropsFor<E>;
}) {
  const key = JSON.stringify(props ?? null);
  useEffect(() => {
    trackUnchecked(event, JSON.parse(key) ?? undefined);
  }, [event, key]);
  return null;
}
