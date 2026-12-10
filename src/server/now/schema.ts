import { z } from "zod";
import type { CityCode } from "@/config/cities";
import type { QuotaRefusal } from "@/server/quota/types";
import type { CurrentWeather } from "@/server/weather/types";

/** Minutes saved recorded for each accepted proposal ("Go"), once per request. */
export const NOW_MINUTES_SAVED_PER_GO = 10;

export const NOW_BUDGETS = ["1", "2", "3"] as const;
export const NOW_ENERGIES = ["low", "normal", "high"] as const;
export const NOW_GROUPS = [
  "solo",
  "couple",
  "friends",
  "family",
  "slow",
] as const;
export const NOW_INTENTS = ["eat", "drink", "see", "surprise"] as const;

export type NowEnergy = (typeof NOW_ENERGIES)[number];
export type NowGroup = (typeof NOW_GROUPS)[number];

/**
 * What the traveller sends. The coordinates are used in memory only (city, places,
 * weather, walking time) and never stored or sent to the AI. `timeZone` (IANA, from the
 * browser) is used only outside the launch cities, to read opening hours; a launch city
 * always uses its own zone.
 */
export const NowInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  budget: z.enum(NOW_BUDGETS),
  energy: z.enum(NOW_ENERGIES),
  group: z.enum(NOW_GROUPS),
  stroller: z.boolean(),
  intent: z.enum(NOW_INTENTS),
  hoursFree: z.number().min(1).max(12).optional(),
  timeZone: z.string().max(64).optional(),
});
export type NowInput = z.infer<typeof NowInput>;

/** One short text for one candidate, keyed by the candidate ID. */
const IdText = (max: number) =>
  z.object({ id: z.string(), text: z.string().max(max) });

/**
 * What the model returns (structured output). `reasons` and `tips` are lists of
 * `{ id, text }`, not records: the SDK's `zodOutputFormat` turns a `z.record` into an
 * empty object with `additionalProperties: false`, so the model could only answer `{}`.
 * The length limits reach the model as schema descriptions and are checked here.
 */
export const NowAiOutput = z.object({
  primaryId: z.string(),
  planBId: z.string(),
  spinIds: z.array(z.string()).max(3),
  reasons: z.array(IdText(160)).max(12),
  tips: z.array(IdText(120)).max(12),
});
export type NowAiOutput = z.infer<typeof NowAiOutput>;

/**
 * The schema for one request: `NowAiOutput` plus the rule that the primary and plan B
 * are two different IDs from the candidate set. A violation is an invalid output, so
 * `runStructured` retries it once and then fails (no invented places). Unknown spin IDs
 * are not an error here: the service drops them. The JSON schema sent to the model is
 * the same for every request (refinements are not part of it).
 */
export function nowOutputFor(candidateIds: Iterable<string>) {
  const ids = new Set(candidateIds);
  return NowAiOutput.superRefine((out, ctx) => {
    if (!ids.has(out.primaryId)) {
      ctx.addIssue({ code: "custom", message: "unknown primaryId" });
    }
    if (!ids.has(out.planBId)) {
      ctx.addIssue({ code: "custom", message: "unknown planBId" });
    }
    if (out.primaryId === out.planBId) {
      ctx.addIssue({ code: "custom", message: "planBId repeats primaryId" });
    }
  });
}

export type NowOption = {
  placeId: string;
  name: string;
  reason: string;
  tip: string;
  walkMinutes: number;
  /** Local closing time "HH:MM" in the place's time zone; null when it does not close. */
  openUntil: string | null;
  /** Google Maps walking directions to the place (a plain link, no API call). */
  mapsUrl: string;
};

export type NowProposal = {
  requestId: string;
  primary: NowOption;
  planB: NowOption;
  spins: NowOption[];
  /** Null when the weather service could not be reached. */
  weather: CurrentWeather | null;
  city: CityCode;
};

export type NowTooFew = {
  requestId: null;
  tooFew: true;
  suggestion: "widen" | "change_intent";
};

export type NowResult = NowProposal | NowTooFew;

export type NowError = QuotaRefusal | "places_failed" | "ai_failed";
