"use client";

import { ArrowLeft, CloudSun, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type Ref,
} from "react";
import { BetaBadge } from "@/components/app/BetaBadge";
import { track } from "@/lib/analytics";
import type { NowOption, NowProposal } from "@/server/now/schema";
import { GoLink, NowCardLive, OptionFacts } from "./NowCardLive";

/** A horizontal drag this long (px) spins the card (left) or goes back (right). */
const SWIPE_PX = 60;
/** Below this the pointer is a tap, not a drag (links and buttons keep their click). */
const DRAG_START_PX = 10;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Server render: assume reduced (the card never follows a finger before hydration). */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => true,
  );
}

// At least 24 px tall, so the two links stay usable side by side (WCAG 2.5.8).
const credit =
  "inline-flex min-h-6 items-center text-text underline underline-offset-2 hover:no-underline focus-visible:outline-accent rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2";

/** OpenStreetMap and MET Norway attribution, and the opening-hours caveat (D41). */
export function NowCredits() {
  const t = useTranslations("Now.credits");
  return (
    <div className="text-muted flex flex-col gap-1 text-xs">
      <p>{t("hours")}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className={credit}
        >
          {t("osm")}
        </a>
        <a
          href="https://www.met.no/en"
          target="_blank"
          rel="noopener noreferrer"
          className={credit}
        >
          {t("met")}
        </a>
      </p>
    </div>
  );
}

/**
 * The live Now answer: the main card (primary, then up to 3 spins), plan B smaller
 * underneath, the weather, the "beta outside launch cities" label for city `other`, and
 * the credits. "Spin" (button, or a swipe left on the card) shows the next option
 * without a new request; at the last one it is disabled (aria-disabled, so it keeps the
 * focus). "Previous card" (button, or a swipe right) goes back to any earlier option. Each new option is announced. The spin-in animation lives in CSS and is off
 * under prefers-reduced-motion, where the card also does not follow the finger.
 */
export function SpinDeck({
  result,
  onGo,
  headingRef,
}: {
  result: NowProposal;
  onGo: (option: NowOption) => void;
  /** The main card's heading, focused by the flow when the answer appears. */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const t = useTranslations("Now.card");
  const reduced = usePrefersReducedMotion();
  const spinsId = useId();
  const options = [result.primary, ...result.spins];
  const [index, setIndex] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [dragX, setDragX] = useState(0);
  const drag = useRef<{ id: number; x: number; active: boolean } | null>(null);
  const spinButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  // The card (and its buttons) is re-mounted for each option, so the animation
  // replays: a button pressed from the keyboard gets its focus back (Back falls
  // back to Spin when it disappears on the first card).
  const refocus = useRef<"spin" | "back" | null>(null);

  useEffect(() => {
    const target = refocus.current;
    if (!target) return;
    refocus.current = null;
    (target === "back" && backButton.current
      ? backButton.current
      : spinButton.current
    )?.focus();
  }, [index]);

  const current = options[index] ?? result.primary;
  const left = options.length - 1 - index;

  function show(next: number) {
    setIndex(next);
    setAnnounce(
      t("announce", {
        current: next + 1,
        total: options.length,
        name: options[next]?.name ?? "",
      }),
    );
  }

  function spin() {
    if (left <= 0) return;
    if (document.activeElement === spinButton.current) refocus.current = "spin";
    track("now_spin", { index: index + 1 });
    show(index + 1);
  }

  function back() {
    if (index <= 0) return;
    if (document.activeElement === backButton.current) refocus.current = "back";
    show(index - 1);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    drag.current = { id: event.pointerId, x: event.clientX, active: false };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x;
    if (!state.active && Math.abs(dx) > DRAG_START_PX) {
      // A real drag: from here the card takes the pointer (a tap keeps its click).
      state.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (state.active && !reduced) setDragX(dx);
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    drag.current = null;
    setDragX(0);
    if (!state.active) return;
    const dx = event.clientX - state.x;
    if (dx <= -SWIPE_PX) spin();
    else if (dx >= SWIPE_PX) back();
  }

  const weather = result.weather;

  return (
    <div className="flex flex-col gap-5">
      {result.city === "other" || weather ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {result.city === "other" ? (
            <BetaBadge label={t("betaOther")} />
          ) : null}
          {weather ? (
            <p className="text-muted flex items-center gap-1.5">
              <CloudSun aria-hidden="true" className="size-4" />
              {t("weather", {
                temp: Math.round(weather.tempC),
                condition: t(`conditions.${weather.condition}`),
              })}
            </p>
          ) : null}
        </div>
      ) : null}

      <section aria-label={t("region")} className="flex flex-col gap-3">
        <div
          key={index}
          data-now-live=""
          data-spun={index > 0 ? "" : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          style={dragX ? { translate: `${dragX}px 0` } : undefined}
          className="touch-pan-y"
        >
          <NowCardLive
            option={current}
            headingRef={index === 0 ? headingRef : undefined}
            onGo={onGo}
            actions={
              <>
                {index > 0 ? (
                  <button
                    ref={backButton}
                    type="button"
                    onClick={back}
                    aria-label={t("back")}
                    className="bg-surface-2 text-text focus-visible:outline-accent hover:bg-surface inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-current/20 px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <ArrowLeft aria-hidden="true" className="size-4" />
                  </button>
                ) : null}
                <button
                  ref={spinButton}
                  type="button"
                  aria-disabled={left <= 0}
                  aria-describedby={spinsId}
                  onClick={spin}
                  className="bg-surface-2 text-text focus-visible:outline-accent hover:bg-surface inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-current/20 px-5 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
                >
                  {t("spin")}
                  <RotateCw aria-hidden="true" className="size-4" />
                </button>
              </>
            }
          />
        </div>
        <p id={spinsId} className="text-muted text-sm">
          {t("spinsLeft", { count: left })}
          {left > 0 ? ` ${t("swipeHint")}` : ""}
        </p>
        <p aria-live="polite" data-now-announce="" className="sr-only">
          {announce}
        </p>
      </section>

      <section
        aria-labelledby={`${spinsId}-planb`}
        className="bg-surface flex flex-col gap-2 rounded-2xl p-4"
      >
        <p
          id={`${spinsId}-planb`}
          className="text-muted text-xs font-semibold tracking-wide uppercase"
        >
          {t("planB")}
        </p>
        <h3 className="font-heading text-lg font-extrabold break-words">
          {result.planB.name}
        </h3>
        {result.planB.reason ? (
          <p className="text-muted text-sm">{result.planB.reason}</p>
        ) : null}
        <OptionFacts option={result.planB} small />
        <div>
          <GoLink option={result.planB} onGo={onGo} />
        </div>
      </section>

      <NowCredits />
    </div>
  );
}
