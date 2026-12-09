"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, type RefObject } from "react";
import { LocationExplainer } from "@/components/app/LocationExplainer";
import { Button } from "@/components/ui/Button";
import { CITY_CODES, type CityCode } from "@/config/cities";
import { locateCity } from "@/lib/geolocate";

const field =
  "bg-surface text-text border-muted focus-visible:outline-accent h-12 w-full rounded-xl border px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-2";

type LocationState = "idle" | "explaining" | "locating" | "found" | "failed";

/**
 * The 5 launch cities and "other". With no city yet (`value` ""), the list starts on an
 * empty "Choose the city" option and the form asks for one before sending. The location
 * button first shows the explainer; the browser is asked for the position only after
 * the user agrees, and only the resulting city is kept (never the coordinates).
 */
export function CityPicker({
  value,
  onChange,
  invalid = false,
  describedBy,
  selectRef,
}: {
  value: CityCode | "";
  onChange: (city: CityCode) => void;
  invalid?: boolean;
  describedBy?: string;
  /** Lets the form move focus to the list when the city is missing. */
  selectRef?: RefObject<HTMLSelectElement | null>;
}) {
  const t = useTranslations("Check");
  const location = useTranslations("Location");
  const id = useId();
  const [state, setState] = useState<LocationState>("idle");
  const controls = useRef<HTMLDivElement>(null);
  const ownSelect = useRef<HTMLSelectElement>(null);
  const select = selectRef ?? ownSelect;

  async function allow() {
    setState("locating");
    try {
      onChange(await locateCity());
      setState("found");
    } catch {
      setState("failed");
    }
    // The explainer that held the focus is gone: put it on the list, which now shows
    // the found city (or waits for a choice); the status line announces the outcome.
    requestAnimationFrame(() => select.current?.focus());
  }

  function decline() {
    setState("idle");
    // The explainer is gone: hand the focus back to the button that opened it.
    requestAnimationFrame(() =>
      controls.current?.querySelector("button")?.focus(),
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          {t("city.label")}
        </label>
        <select
          ref={select}
          id={id}
          name="city"
          required
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => {
            setState("idle");
            onChange(event.target.value as CityCode);
          }}
          className={field}
        >
          {value === "" ? (
            <option value="" disabled>
              {t("city.choose")}
            </option>
          ) : null}
          {CITY_CODES.map((code) => (
            <option key={code} value={code}>
              {t(`cities.${code}`)}
            </option>
          ))}
        </select>
      </div>
      {state === "explaining" ? (
        <LocationExplainer onAllow={() => void allow()} onDecline={decline} />
      ) : (
        <div ref={controls} className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            disabled={state === "locating"}
            onClick={() => setState("explaining")}
            className="gap-2"
          >
            <MapPin aria-hidden="true" className="size-4" />
            {location("use")}
          </Button>
          <p role="status" className="text-muted text-sm">
            {state === "found"
              ? location("found")
              : state === "failed"
                ? location("failed")
                : ""}
          </p>
        </div>
      )}
    </div>
  );
}
