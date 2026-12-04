"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  NowCard,
  type NowCardContent,
  type NowCardLabels,
} from "@/components/mocks/NowCard";

// The landing's one dealt moment (spec §5.4): the Now card spins through the
// example proposals, one card every 3.5 s (cycle under 4 s). It pauses while
// hovered or focused and with the pause button; under prefers-reduced-motion
// it shows one card and never moves.
const CYCLE_MS = 3500;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED_QUERY).matches,
    // Server render: assume reduced (static first card) until hydrated.
    () => true,
  );
}

export function NowCardCarousel({
  cards,
  labels,
  label,
  pauseLabel,
  playLabel,
  cardOf,
}: {
  cards: NowCardContent[];
  labels: NowCardLabels;
  label: string;
  pauseLabel: string;
  playLabel: string;
  // One accessible name per dot, e.g. "Card 2 of 3".
  cardOf: string[];
}) {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);

  const running = !reduced && !hovered && !focused && !stopped;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(
      () => setIndex((i) => (i + 1) % cards.length),
      CYCLE_MS,
    );
    return () => window.clearInterval(id);
  }, [running, cards.length]);

  return (
    <div
      data-now-carousel=""
      data-index={index}
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      className="w-full max-w-[460px]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
    >
      <div className="grid">
        {cards.map((card, i) => {
          const active = i === index;
          const motion = reduced
            ? ""
            : "transition-[opacity,translate,visibility] duration-500 ease-[cubic-bezier(.2,.8,.2,1)]";
          const place = active
            ? "visible translate-x-0 opacity-100"
            : `invisible opacity-0 ${i < index ? "-translate-x-6" : "translate-x-6"}`;
          return (
            <div
              key={card.name}
              aria-hidden={!active}
              className={`col-start-1 row-start-1 ${motion} ${place}`}
            >
              <NowCard content={card} labels={labels} />
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex items-center gap-2">
        {cards.map((card, i) => (
          <button
            key={card.name}
            type="button"
            aria-label={cardOf[i]}
            aria-current={i === index ? "true" : undefined}
            onClick={() => setIndex(i)}
            className="focus-visible:outline-accent group inline-flex size-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span
              className={`block h-2 rounded-full transition-colors ${i === index ? "bg-accent w-6" : "bg-surface-2 group-hover:bg-muted w-2"}`}
            />
          </button>
        ))}
        {reduced ? null : (
          <button
            type="button"
            onClick={() => setStopped((s) => !s)}
            aria-label={stopped ? playLabel : pauseLabel}
            className="bg-surface-2 text-text hover:bg-surface focus-visible:outline-accent ml-auto inline-flex size-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {stopped ? (
              <Play aria-hidden="true" className="size-4" />
            ) : (
              <Pause aria-hidden="true" className="size-4" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
