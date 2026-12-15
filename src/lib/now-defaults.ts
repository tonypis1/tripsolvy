import "@/lib/zod-browser";
import { z } from "zod";
import { LAUNCH_CITY_CODES, type LaunchCityCode } from "@/config/cities";
import {
  NOW_BUDGETS,
  NOW_ENERGIES,
  NOW_GROUPS,
  NOW_INTENTS,
} from "@/server/now/schema";

/** localStorage key of an anonymous visitor's Now choices (listed in the cookie policy). */
export const NOW_DEFAULTS_KEY = "ts_now_defaults";

/** The remembered choices last as long as a trip: 72 h without requests. */
const TRIP_IDLE_MS = 72 * 3_600_000;

/**
 * Where the search starts: "gps" (the traveller agreed to share the position, asked
 * again on every search and never stored) or the centre of a launch city picked from
 * the list. Never coordinates.
 */
export const NowPlace = z.union([
  z.literal("gps"),
  z.enum(LAUNCH_CITY_CODES as [LaunchCityCode, ...LaunchCityCode[]]),
]);
export type NowPlace = z.infer<typeof NowPlace>;

/**
 * The Now choices remembered for the next request of the same trip
 * (`trips.now_defaults` for a user, `ts_now_defaults` in the browser for an anonymous
 * visitor), so the second request is one tap. Strict: an unknown field (such as a
 * coordinate) makes the whole value invalid.
 */
export const NowDefaults = z.strictObject({
  budget: z.enum(NOW_BUDGETS),
  energy: z.enum(NOW_ENERGIES),
  group: z.enum(NOW_GROUPS),
  stroller: z.boolean(),
  intent: z.enum(NOW_INTENTS),
  hoursFree: z.number().int().min(1).max(12).nullable(),
  place: NowPlace.nullable(),
});
export type NowDefaults = z.infer<typeof NowDefaults>;

/** The first visit's choices: mid budget, normal energy, solo, "surprise me". */
export const FALLBACK_NOW_DEFAULTS: NowDefaults = {
  budget: "2",
  energy: "normal",
  group: "solo",
  stroller: false,
  intent: "surprise",
  hoursFree: null,
  place: null,
};

/** The value as Now choices, or null when it is not a valid set. */
export function parseNowDefaults(value: unknown): NowDefaults | null {
  const parsed = NowDefaults.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const Stored = z.object({ defaults: z.unknown(), savedAt: z.iso.datetime() });

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

/** An anonymous visitor's choices, unless missing, broken or older than one trip. */
export function readStoredNowDefaults(
  storage: ReadStorage,
  now: Date,
): NowDefaults | null {
  try {
    const raw = storage.getItem(NOW_DEFAULTS_KEY);
    if (!raw) return null;
    const stored = Stored.safeParse(JSON.parse(raw));
    if (!stored.success) return null;
    const age = now.getTime() - Date.parse(stored.data.savedAt);
    if (age > TRIP_IDLE_MS) return null;
    return parseNowDefaults(stored.data.defaults);
  } catch {
    return null;
  }
}

/** Saves an anonymous visitor's choices; storage that refuses is ignored. */
export function writeStoredNowDefaults(
  storage: WriteStorage,
  defaults: NowDefaults,
  now: Date,
): void {
  try {
    storage.setItem(
      NOW_DEFAULTS_KEY,
      JSON.stringify({ defaults, savedAt: now.toISOString() }),
    );
  } catch {
    // Private mode or storage full: the next visit starts from the plain choices.
  }
}
