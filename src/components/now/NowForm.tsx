"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { LocationExplainer } from "@/components/app/LocationExplainer";
import { OfflineNotice } from "@/components/app/OfflineNotice";
import { Button } from "@/components/ui/Button";
import {
  LAUNCH_CITIES,
  LAUNCH_CITY_CODES,
  type CityCode,
  type LatLng,
  type LaunchCityCode,
} from "@/config/cities";
import { locatePoint } from "@/lib/geolocate";
import type { NowDefaults } from "@/lib/now-defaults";
import { useHydrated } from "@/lib/use-hydrated";
import { useOnline } from "@/lib/use-online";
import {
  NOW_BUDGETS,
  NOW_ENERGIES,
  NOW_GROUPS,
  NOW_INTENTS,
} from "@/server/now/schema";

/** Errors the form shows: its own (location, area) and the ones the request returns. */
export const NOW_ERROR_KEYS = [
  "location",
  "noArea",
  "places_failed",
  "ai_failed",
  "rate_limited",
  "fair_use",
  "budget_free_paused",
  "budget_all_paused",
  "unauthenticated",
  "closed",
  "bad_request",
  "too_large",
  "server_error",
  "network",
] as const;

export type NowErrorKey = (typeof NOW_ERROR_KEYS)[number];

/** An error code from the route as a key we have words for (else a server error). */
export function toNowErrorKey(code: unknown): NowErrorKey {
  return (NOW_ERROR_KEYS as readonly unknown[]).includes(code)
    ? (code as NowErrorKey)
    : "server_error";
}

const HOURS = [1, 2, 3, 4, 6, 8] as const;

const field =
  "bg-surface text-text border-muted focus-visible:outline-accent h-12 w-full rounded-xl border px-4 text-base focus-visible:outline-2 focus-visible:outline-offset-2";

const chip =
  "bg-surface text-text peer-checked:bg-accent peer-checked:text-on-accent peer-focus-visible:outline-accent flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-current/20 px-4 py-2 text-sm font-semibold transition-colors peer-checked:border-transparent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2";

/**
 * A group of choice chips: native radios (arrow keys, one tab stop) stretched invisibly
 * over each chip, so the chip is the click target and the radio keeps the semantics.
 */
function ChipGroup<T extends string>({
  name,
  legend,
  values,
  value,
  onChange,
  label,
}: {
  name: string;
  legend: string;
  values: readonly T[];
  value: T;
  onChange: (value: T) => void;
  label: (value: T) => ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {values.map((option) => (
          <label key={option} className="relative">
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-full"
            />
            <span className={chip}>{label(option)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Mode = "unset" | "gps" | "area";

/**
 * The Now choices (intent, budget, energy, group, stroller, free time) and where the
 * search starts. The location is asked only after the explainer, the first time a
 * search needs it; declining, or a browser that refuses, opens the area list (the
 * centre of a launch city: no free geocoding in the MVP). Starts from `initial` (the
 * trip's remembered choices), so the second request is one tap.
 */
export function NowForm({
  initial,
  tripCity,
  pending,
  error = null,
  remembered = false,
  onSubmit,
}: {
  initial: NowDefaults;
  /** The active trip's city: its centre is the area offered first. */
  tripCity: CityCode | null;
  pending: boolean;
  /** An error from the last request, shown under the form. */
  error?: NowErrorKey | null;
  /** The choices came from this trip: says so. */
  remembered?: boolean;
  onSubmit: (choices: NowDefaults, origin: LatLng) => void;
}) {
  const t = useTranslations("Now");
  const cities = useTranslations("Check.cities");
  const hydrated = useHydrated();
  const id = useId();
  const errorId = `${id}-error`;
  const offlineId = `${id}-offline`;
  const online = useOnline();

  const [intent, setIntent] = useState(initial.intent);
  const [budget, setBudget] = useState(initial.budget);
  const [energy, setEnergy] = useState(initial.energy);
  const [group, setGroup] = useState(initial.group);
  const [stroller, setStroller] = useState(initial.stroller);
  const [hoursFree, setHoursFree] = useState<number | null>(initial.hoursFree);
  const [mode, setMode] = useState<Mode>(
    initial.place === "gps" ? "gps" : initial.place ? "area" : "unset",
  );
  const [area, setArea] = useState<LaunchCityCode | "">(
    initial.place && initial.place !== "gps"
      ? initial.place
      : tripCity && tripCity !== "other"
        ? tripCity
        : "",
  );
  // Why the explainer is open: a search waiting for the position, or the
  // "use my location" button (which only switches the mode).
  const [explaining, setExplaining] = useState<"search" | "switch" | null>(
    null,
  );
  const [locating, setLocating] = useState(false);
  const [ownError, setOwnError] = useState<NowErrorKey | null>(null);
  const areaSelect = useRef<HTMLSelectElement>(null);
  const placeButton = useRef<HTMLDivElement>(null);
  const focusArea = useRef(false);

  useEffect(() => {
    if (focusArea.current && mode === "area" && !explaining) {
      focusArea.current = false;
      areaSelect.current?.focus();
    }
  }, [mode, explaining]);

  // The form's own error (location, area) wins; it is cleared on every submit, so a
  // request's error shows after it.
  const shown = ownError ?? error;
  const busy = pending || locating;

  function choices(place: NowDefaults["place"]): NowDefaults {
    return { intent, budget, energy, group, stroller, hoursFree, place };
  }

  function toArea(problem: NowErrorKey | null) {
    setOwnError(problem);
    setExplaining(null);
    focusArea.current = true;
    setMode("area");
  }

  async function searchHere() {
    setLocating(true);
    try {
      const origin = await locatePoint();
      setMode("gps");
      setExplaining(null);
      onSubmit(choices("gps"), origin);
    } catch {
      toArea("location");
    } finally {
      setLocating(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !online) return;
    setOwnError(null);
    if (mode === "area") {
      if (!area) {
        setOwnError("noArea");
        areaSelect.current?.focus();
        return;
      }
      onSubmit(choices(area), LAUNCH_CITIES[area]);
      return;
    }
    if (mode === "gps") {
      void searchHere();
      return;
    }
    setExplaining("search");
  }

  function allow() {
    if (explaining === "switch") {
      setExplaining(null);
      setMode("gps");
      requestAnimationFrame(() =>
        placeButton.current?.querySelector("button")?.focus(),
      );
      return;
    }
    void searchHere();
  }

  return (
    <form
      onSubmit={submit}
      aria-busy={busy}
      noValidate
      data-hydrated={hydrated ? "" : undefined}
      className="flex flex-col gap-6"
    >
      {remembered ? (
        <p className="text-muted text-sm">{t("remembered")}</p>
      ) : null}
      <ChipGroup
        name="intent"
        legend={t("intent.legend")}
        values={NOW_INTENTS}
        value={intent}
        onChange={setIntent}
        label={(value) => t(`intent.${value}`)}
      />
      <ChipGroup
        name="budget"
        legend={t("budget.legend")}
        values={NOW_BUDGETS}
        value={budget}
        onChange={setBudget}
        label={(value) => (
          <>
            {t(`budget.${value}`)}{" "}
            <span className="font-normal">{t(`budget.${value}Hint`)}</span>
          </>
        )}
      />
      <ChipGroup
        name="energy"
        legend={t("energy.legend")}
        values={NOW_ENERGIES}
        value={energy}
        onChange={setEnergy}
        label={(value) => t(`energy.${value}`)}
      />
      <ChipGroup
        name="group"
        legend={t("group.legend")}
        values={NOW_GROUPS}
        value={group}
        onChange={setGroup}
        label={(value) => t(`group.${value}`)}
      />
      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
        <input
          type="checkbox"
          name="stroller"
          checked={stroller}
          onChange={(event) => setStroller(event.target.checked)}
          className="accent-accent size-5"
        />
        {t("stroller")}
      </label>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-hours`} className="text-sm font-semibold">
          {t("hours.label")}
        </label>
        <select
          id={`${id}-hours`}
          name="hoursFree"
          value={hoursFree ?? ""}
          onChange={(event) =>
            setHoursFree(event.target.value ? Number(event.target.value) : null)
          }
          className={field}
        >
          <option value="">{t("hours.any")}</option>
          {HOURS.map((count) => (
            <option key={count} value={count}>
              {t("hours.count", { count })}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-semibold">
          {t("where.legend")}
        </legend>
        {explaining ? (
          <LocationExplainer
            namespace="Now.location"
            onAllow={allow}
            onDecline={() => toArea(null)}
          />
        ) : mode === "area" ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              <label htmlFor={`${id}-area`} className="text-sm font-semibold">
                {t("where.area")}
              </label>
              <select
                ref={areaSelect}
                id={`${id}-area`}
                name="area"
                value={area}
                aria-invalid={shown === "noArea" || undefined}
                aria-describedby={`${id}-area-hint${shown ? ` ${errorId}` : ""}`}
                onChange={(event) => {
                  setArea(event.target.value as LaunchCityCode);
                  if (ownError === "noArea") setOwnError(null);
                }}
                className={field}
              >
                {area === "" ? (
                  <option value="" disabled>
                    {t("where.chooseArea")}
                  </option>
                ) : null}
                {LAUNCH_CITY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {cities(code)}
                  </option>
                ))}
              </select>
              <p id={`${id}-area-hint`} className="text-muted text-sm">
                {t("where.areaHint")}
              </p>
            </div>
            <div>
              <Button
                variant="secondary"
                className="gap-2"
                onClick={() => setExplaining("switch")}
              >
                <MapPin aria-hidden="true" className="size-4" />
                {t("where.useGps")}
              </Button>
            </div>
          </div>
        ) : (
          <div
            ref={placeButton}
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            <p className="flex items-center gap-2 text-sm">
              <MapPin aria-hidden="true" className="text-accent size-4" />
              {mode === "gps" ? t("where.gps") : t("where.ask")}
            </p>
            <Button variant="secondary" onClick={() => toArea(null)}>
              {t("where.pickArea")}
            </Button>
          </div>
        )}
      </fieldset>

      {shown ? (
        <p
          id={errorId}
          role="alert"
          className="border-danger rounded-xl border-2 p-4 font-semibold"
        >
          {t(`errors.${shown}`)}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          aria-disabled={busy || !online}
          aria-describedby={online ? undefined : offlineId}
        >
          {busy ? t("pending") : t("submit")}
        </Button>
        {online ? null : <OfflineNotice id={offlineId} text={t("offline")} />}
        <p role="status" className="text-muted text-sm">
          {busy ? t("pending") : ""}
        </p>
      </div>
    </form>
  );
}
