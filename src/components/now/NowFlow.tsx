"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { FeedbackThumbs } from "@/components/app/FeedbackThumbs";
import {
  PaywallPrompt,
  type PaywallReason,
} from "@/components/app/PaywallPrompt";
import { SignUpPrompt } from "@/components/app/SignUpPrompt";
import { Button } from "@/components/ui/Button";
import type { CityCode, LatLng } from "@/config/cities";
import { track } from "@/lib/analytics";
import {
  FALLBACK_NOW_DEFAULTS,
  NOW_DEFAULTS_KEY,
  readStoredNowDefaults,
  writeStoredNowDefaults,
  type NowDefaults,
} from "@/lib/now-defaults";
import type {
  NowOption,
  NowProposal,
  NowResult,
  NowTooFew,
} from "@/server/now/schema";
import { NowForm, toNowErrorKey, type NowErrorKey } from "./NowForm";
import { SpinDeck } from "./SpinDeck";
import { TooFew } from "./TooFew";

type View =
  | { kind: "form" }
  | { kind: "result"; result: NowProposal }
  | { kind: "tooFew"; suggestion: NowTooFew["suggestion"] }
  | { kind: "paywall"; reason: PaywallReason; passCity?: CityCode }
  | { kind: "signUp" };

type Answer = { result?: NowResult; error?: unknown; passCity?: CityCode };

const subscribeNever = () => () => {};

/**
 * The anonymous visitor's stored choices as a string snapshot (stable between renders),
 * read only in the browser; null on the server and for signed-in users.
 */
function useStoredDefaults(enabled: boolean): NowDefaults | null {
  const raw = useSyncExternalStore(
    subscribeNever,
    () => {
      if (!enabled) return null;
      try {
        return localStorage.getItem(NOW_DEFAULTS_KEY);
      } catch {
        return null;
      }
    },
    () => null,
  );
  return useMemo(
    () =>
      raw === null
        ? null
        : readStoredNowDefaults({ getItem: () => raw }, new Date()),
    [raw],
  );
}

/**
 * The Now screen: the choices, then the answer (the card with its spins, the honest
 * "too few places" answer, the paywall or the sign-up prompt). The choices are
 * remembered for the next request of the trip: on the trip for a user (the route saves
 * them), in this browser for an anonymous visitor. Focus follows the content: the place
 * name or prompt heading when an answer appears, the search button when starting over.
 */
export function NowFlow({
  initial,
  tripCity,
  actorKind,
}: {
  /** A user's remembered choices for the active trip, or null. */
  initial: NowDefaults | null;
  tripCity: CityCode | null;
  actorKind: "user" | "anon";
}) {
  const locale = useLocale();
  const t = useTranslations("Now.card");
  const stored = useStoredDefaults(actorKind === "anon");
  const remembered = initial ?? stored;

  const [view, setView] = useState<View>({ kind: "form" });
  // The choices of the last search in this visit: the form starts from them after it.
  const [last, setLast] = useState<NowDefaults | null>(null);
  const [error, setError] = useState<NowErrorKey | null>(null);
  const [pending, setPending] = useState(false);

  const heading = useRef<HTMLHeadingElement>(null);
  const formArea = useRef<HTMLDivElement>(null);
  const focusNext = useRef<"heading" | "submit" | null>(null);
  const goSent = useRef(new Set<string>());

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "heading") heading.current?.focus();
    else if (target === "submit")
      formArea.current?.querySelector<HTMLElement>("[type=submit]")?.focus();
  }, [view]);

  useEffect(() => {
    if (error) track("error_shown", { type: error, service: "now" });
  }, [error]);

  async function search(choices: NowDefaults, origin: LatLng) {
    if (pending) return;
    setError(null);
    setPending(true);
    setLast(choices);
    track("now_requested");
    try {
      let response: Response;
      try {
        response = await fetch("/api/now", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lat: origin.lat,
            lng: origin.lng,
            budget: choices.budget,
            energy: choices.energy,
            group: choices.group,
            stroller: choices.stroller,
            intent: choices.intent,
            ...(choices.hoursFree ? { hoursFree: choices.hoursFree } : {}),
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            locale,
            ...(choices.place ? { place: choices.place } : {}),
          }),
        });
      } catch {
        setError("network");
        return;
      }
      const answer = (await response.json().catch(() => ({}))) as Answer;
      if (response.ok && answer.result) {
        if (actorKind === "anon") {
          writeStoredNowDefaults(localStorage, choices, new Date());
        }
        focusNext.current = "heading";
        if (answer.result.requestId !== null) {
          track("now_proposal_shown", {
            city: answer.result.city,
            options: 2 + answer.result.spins.length,
          });
        }
        setView(
          answer.result.requestId === null
            ? { kind: "tooFew", suggestion: answer.result.suggestion }
            : { kind: "result", result: answer.result },
        );
      } else if (answer.error === "no_credit" && actorKind === "anon") {
        focusNext.current = "heading";
        setView({ kind: "signUp" });
        track("paywall_shown", { reason: "sign_up", service: "now" });
      } else if (
        answer.error === "no_credit" ||
        answer.error === "pass_other_city"
      ) {
        focusNext.current = "heading";
        setView({
          kind: "paywall",
          reason: answer.error,
          passCity: answer.passCity,
        });
        track("paywall_shown", { reason: answer.error, service: "now" });
      } else {
        setError(
          response.status === 413 ? "too_large" : toNowErrorKey(answer.error),
        );
      }
    } finally {
      setPending(false);
    }
  }

  /** "Go": recorded once per request (the route is idempotent too); the link opens. */
  function go(result: NowProposal, option: NowOption) {
    const { requestId } = result;
    if (goSent.current.has(requestId)) return;
    goSent.current.add(requestId);
    track("now_go", {
      option:
        option === result.primary
          ? "primary"
          : option === result.planB
            ? "plan_b"
            : "spin",
    });
    void fetch(`/api/now/${requestId}/go`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ placeId: option.placeId }),
      keepalive: true,
    }).catch(() => {
      // Counting the minutes saved is best effort; the directions already opened.
    });
  }

  function startOver() {
    setError(null);
    focusNext.current = "submit";
    setView({ kind: "form" });
  }

  if (view.kind !== "form") {
    return (
      <div className="flex flex-col gap-6">
        {view.kind === "result" ? (
          <>
            <SpinDeck
              result={view.result}
              headingRef={heading}
              onGo={(option) => go(view.result, option)}
            />
            <FeedbackThumbs requestId={view.result.requestId} />
          </>
        ) : view.kind === "tooFew" ? (
          <TooFew
            suggestion={view.suggestion}
            headingRef={heading}
            onAgain={startOver}
          />
        ) : view.kind === "signUp" ? (
          <SignUpPrompt headingRef={heading} />
        ) : (
          <PaywallPrompt
            reason={view.reason}
            passCity={view.passCity}
            service="now"
            headingRef={heading}
          />
        )}
        {view.kind === "tooFew" ? null : (
          <div>
            <Button variant="secondary" onClick={startOver}>
              {t("again")}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const start = last ?? remembered ?? FALLBACK_NOW_DEFAULTS;
  return (
    <div ref={formArea}>
      <NowForm
        // Remount when the anonymous visitor's stored choices appear after hydration.
        key={stored ? "stored" : "initial"}
        initial={start}
        tripCity={tripCity}
        pending={pending}
        error={error}
        remembered={!last && remembered !== null}
        onSubmit={(choices, origin) => void search(choices, origin)}
      />
    </div>
  );
}
