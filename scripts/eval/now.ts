// The Now suite. Runs every scenario in evals/now/scenarios.json through the same path as
// production after the places search: the production candidate filter, the same prompt
// (`now.v1`), the same user-turn builder (`buildNowContent`), the same per-request
// ID-validating schema (`nowOutputFor`), effort, max tokens, adapter and `runStructured`
// (one retry on an invalid output). Only the places and weather providers are replaced
// by the scenario's fixtures, so no Overpass or MET Norway call is made. The output is
// graded by `gradeNow` and the report goes to .tmp/evals/now-<date>.md.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AI_CONFIG } from "@/config/ai";
import { LAUNCH_CITIES, LAUNCH_CITY_CODES, type LatLng } from "@/config/cities";
import { routing } from "@/i18n/routing";
import { AiInvalidOutputError } from "@/server/ai/errors";
import { FakeAiProvider, type FakeStep } from "@/server/ai/fake";
import { costEur } from "@/server/ai/prices";
import { loadPrompt } from "@/server/ai/prompts";
import type { AiContent, AiProvider, AiUsage } from "@/server/ai/provider";
import { runStructured } from "@/server/ai/run";
import {
  MAX_CANDIDATES,
  filterCandidates,
  paceFor,
} from "@/server/now/candidates";
import { NowInput, nowOutputFor, type NowAiOutput } from "@/server/now/schema";
import {
  MAX_TOKENS,
  MIN_CANDIDATES,
  PROMPT_VERSION,
  buildNowContent,
  timeZoneFor,
} from "@/server/now/service";
import { walkingMinutes, type WalkingPace } from "@/server/now/walking";
import type { PlaceCandidate } from "@/server/places/types";
import { evalDate, realProvider, type EvalOptions } from "./cli";
import type { SuiteRun } from "./check";
import {
  eligibleIds,
  gradeNow,
  type NowKeyConstraint,
  type NowScenario,
} from "./grade";
import { renderReport, type CaseResult } from "./report";

const SCENARIOS_FILE = join("evals", "now", "scenarios.json");
const KEY_KINDS: readonly NowKeyConstraint["kind"][] = [
  "kids",
  "rain",
  "budget",
  "closing_time",
  "none",
];

// Token estimate for one Now call (the pre-run cost estimate, and the usage the fake
// provider reports in a dry run): the system prompt and the user turn at 3 characters
// per token (English/Italian text with JSON is closer to 4, so this is on the high
// side), plus the JSON schema and request framing, uncached. Output: the small JSON
// answer plus adaptive thinking at low effort.
const ZERO_USAGE: AiUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

const CHARS_PER_TOKEN = 3;
const SCHEMA_OVERHEAD_TOKENS = 600;
const ESTIMATE_OUTPUT_TOKENS = 1_500;

/** Thrown for a scenario file that does not describe a valid eval. */
export class ScenarioError extends Error {}

function invalid(id: string, message: string): never {
  throw new ScenarioError(`Scenario ${id}: ${message}`);
}

/** Parses and checks the scenario file: every rule the grader relies on. */
export function loadScenarios(raw: string): NowScenario[] {
  const scenarios = JSON.parse(raw) as NowScenario[];
  const ids = new Set<string>();
  for (const s of scenarios) {
    if (ids.has(s.id)) invalid(s.id, "duplicate id");
    ids.add(s.id);
    if (!(LAUNCH_CITY_CODES as readonly string[]).includes(s.city)) {
      invalid(s.id, `not a launch city: ${s.city}`);
    }
    if (!(routing.locales as readonly string[]).includes(s.locale)) {
      invalid(s.id, `unknown locale ${s.locale}`);
    }
    if (Number.isNaN(new Date(s.now).getTime())) {
      invalid(s.id, `bad time ${s.now}`);
    }
    const city = LAUNCH_CITIES[s.city];
    if (!NowInput.safeParse({ ...s.input, ...city }).success) {
      invalid(s.id, "input does not match NowInput");
    }
    if (s.candidates.length < 4 || s.candidates.length > MAX_CANDIDATES) {
      invalid(s.id, `needs 4-${MAX_CANDIDATES} candidates`);
    }
    const candidateIds = new Set(s.candidates.map((c) => c.id));
    if (candidateIds.size !== s.candidates.length) {
      invalid(s.id, "duplicate candidate id");
    }
    for (const c of s.candidates) {
      if (!Number.isInteger(c.walkMinutes) || c.walkMinutes < 1) {
        invalid(s.id, `${c.id}: walkMinutes must be a whole number >= 1`);
      }
    }
    const eligible = eligibleIds(s);
    if (eligible.size < MIN_CANDIDATES) {
      invalid(s.id, "fewer than 2 candidates survive the filter");
    }
    if (s.acceptable.length < 2) invalid(s.id, "needs 2+ acceptable IDs");
    for (const id of s.acceptable) {
      if (!eligible.has(id)) {
        invalid(s.id, `acceptable ${id} is not a candidate the AI receives`);
      }
    }
    const kind = s.keyConstraint.kind;
    if (!KEY_KINDS.includes(kind)) invalid(s.id, `unknown key ${kind}`);
    if (
      kind !== "none" &&
      routing.locales.some((l) => s.keyConstraint.terms[l].length === 0)
    ) {
      invalid(s.id, "key-constraint terms are needed in both languages");
    }
  }
  return scenarios;
}

/** A point `metres` away from `origin` towards `bearing` (radians; flat-earth is fine at this scale). */
function offset(origin: LatLng, metres: number, bearing: number): LatLng {
  const metresPerDegree = 111_195; // haversineKm's earth radius, per degree of latitude
  const lat = origin.lat + (metres * Math.cos(bearing)) / metresPerDegree;
  const lng =
    origin.lng +
    (metres * Math.sin(bearing)) /
      (metresPerDegree * Math.cos((origin.lat * Math.PI) / 180));
  return { lat, lng };
}

/**
 * The distance at which the production `walkingMinutes` gives exactly `minutes`: the
 * middle of the range between the two boundaries, found by bisection on the production
 * function itself (so the walking constants are not copied here).
 */
function placeAt(
  origin: LatLng,
  minutes: number,
  bearing: number,
  pace: WalkingPace,
): LatLng {
  const walk = (m: number) =>
    walkingMinutes(origin, offset(origin, m, bearing), pace);
  const boundary = (target: number) => {
    // Smallest distance with walk(d) >= target.
    let lo = 0;
    let hi = 10_000;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (walk(mid) >= target) hi = mid;
      else lo = mid;
    }
    return hi;
  };
  const start = boundary(minutes);
  const end = boundary(minutes + 1);
  return offset(origin, (start + end) / 2, bearing);
}

/**
 * The scenario as the places provider would return it: the traveller at the city centre
 * and every fixture placed (spread around them) so that the production walking time at
 * the scenario's pace is the fixture's `walkMinutes`.
 */
export function candidatesFor(s: NowScenario): {
  origin: LatLng;
  pace: WalkingPace;
  candidates: PlaceCandidate[];
} {
  const { lat, lng } = LAUNCH_CITIES[s.city];
  const origin = { lat, lng };
  const pace = paceFor(s.input.group, s.input.stroller);
  const candidates = s.candidates.map((c, i) => ({
    id: c.id,
    name: c.name,
    ...placeAt(
      origin,
      c.walkMinutes,
      (2 * Math.PI * i) / s.candidates.length,
      pace,
    ),
    types: c.types,
    cuisine: c.cuisine,
    minutesUntilClose: c.minutesUntilClose,
  }));
  return { origin, pace, candidates };
}

/** Everything the production service would send to the AI for this scenario. */
export function promptFor(s: NowScenario): {
  content: AiContent[];
  candidateIds: string[];
} {
  const { origin, pace, candidates } = candidatesFor(s);
  const sent = filterCandidates(candidates, origin);
  const content = buildNowContent({
    input: {
      ...origin,
      ...s.input,
      locale: s.locale,
      // buildNowContent never reads the actor; it is part of the service's input type.
      actor: { kind: "anon", anonId: "eval" },
    },
    candidates: sent,
    pace,
    weather: s.weather,
    now: new Date(s.now),
    timeZone: timeZoneFor(s.city),
  });
  return { content, candidateIds: sent.map((c) => c.id) };
}

const DRY_REASON: Record<
  NowScenario["locale"],
  (term: string | undefined) => string
> = {
  en: (term) =>
    term
      ? `This fits you right now because of ${term}, and it is a short walk.`
      : "This fits you right now, and it is a short walk from here.",
  it: (term) =>
    term
      ? `È la scelta giusta per te adesso per ${term}, ed è a due passi.`
      : "È la scelta giusta per te adesso, ed è a due passi da qui.",
};

/** A fully correct answer for a scenario: what the dry run feeds the grader. */
export function scriptedNowOutput(s: NowScenario): NowAiOutput {
  const [primaryId = "", planBId = ""] = s.acceptable;
  const spinIds = [...eligibleIds(s)]
    .filter((id) => id !== primaryId && id !== planBId)
    .slice(0, 3);
  const text = DRY_REASON[s.locale](s.keyConstraint.terms[s.locale][0]);
  return {
    primaryId,
    planBId,
    spinIds,
    reasons: [
      { id: primaryId, text },
      { id: planBId, text },
    ],
    tips: [],
  };
}

/** The estimated usage of one call, from the real prompt size (see the constants). */
export function estimateUsage(system: string, content: AiContent[]): AiUsage {
  const chars =
    system.length +
    content.reduce((n, c) => n + (c.type === "text" ? c.text.length : 0), 0);
  return {
    inputTokens: Math.ceil(chars / CHARS_PER_TOKEN) + SCHEMA_OVERHEAD_TOKENS,
    outputTokens: ESTIMATE_OUTPUT_TOKENS,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
  };
}

/** One line of the answer, for the example answers in the model comparison. */
function exampleOf(s: NowScenario, out: NowAiOutput): string {
  const name = (id: string) =>
    s.candidates.find((c) => c.id === id)?.name ?? `unknown ${id}`;
  const reason = out.reasons.find((r) => r.id === out.primaryId)?.text ?? "";
  return `[${s.locale}] ${name(out.primaryId)}: "${reason}" | plan B ${name(out.planBId)}`;
}

export async function runNowEval({
  dryRun,
  models,
}: EvalOptions): Promise<SuiteRun> {
  const scenarios = loadScenarios(await readFile(SCENARIOS_FILE, "utf8"));
  const prompt = loadPrompt("now", PROMPT_VERSION);
  const prompts = new Map(scenarios.map((s) => [s.id, promptFor(s)]));
  const usage = new Map(
    scenarios.map((s) => [
      s.id,
      estimateUsage(prompt.text, prompts.get(s.id)?.content ?? []),
    ]),
  );

  const perModelEur = Object.fromEntries(
    models.map((m) => [
      m,
      scenarios.reduce(
        (sum, s) => sum + costEur(m, usage.get(s.id) ?? ZERO_USAGE),
        0,
      ),
    ]),
  );
  const totalEur = Object.values(perModelEur).reduce((a, b) => a + b, 0);
  console.log(
    `Now: estimated cost of a full real run (${scenarios.length} scenarios x ${models.length} models): €${totalEur.toFixed(2)}`,
  );

  let provider: (model: string) => AiProvider;
  if (dryRun) {
    const steps = scenarios.map((s): FakeStep => ({
      output: scriptedNowOutput(s),
      usage: usage.get(s.id),
    }));
    provider = () => new FakeAiProvider(steps);
  } else {
    const real = realProvider();
    provider = () => real;
  }

  const results: CaseResult[] = [];
  for (const model of models) {
    const ai = provider(model);
    for (const s of scenarios) {
      const built = prompts.get(s.id);
      if (!built) continue;
      const started = Date.now();
      try {
        const { output, costEur: cost } = await runStructured(ai, {
          model,
          effort: AI_CONFIG.nowEffort,
          system: prompt.text,
          content: built.content,
          schema: nowOutputFor(built.candidateIds),
          maxTokens: MAX_TOKENS,
        });
        results.push({
          caseId: s.id,
          model,
          grade: gradeNow(s, output),
          latencyMs: Date.now() - started,
          costEur: cost,
          example: exampleOf(s, output),
        });
      } catch (error) {
        // An invalid answer twice (for example an unknown primary or plan B ID) ends
        // here, like the production `ai_failed`: 0 points.
        results.push({
          caseId: s.id,
          model,
          grade: { pass: false, points: 0, notes: [] },
          latencyMs: Date.now() - started,
          // Two invalid answers were still billed (production meters them too).
          costEur:
            error instanceof AiInvalidOutputError
              ? costEur(model, error.usage)
              : 0,
          error: error instanceof Error ? error.name : "unknown error",
        });
      }
      console.log(`now ${model} ${s.id}`);
    }
  }

  const date = evalDate();
  const file = join(".tmp", "evals", `now-${date}${dryRun ? "-dry" : ""}.md`);
  await mkdir(join(".tmp", "evals"), { recursive: true });
  await writeFile(
    file,
    renderReport({
      suite: "Now",
      date,
      dryRun,
      models,
      caseCount: scenarios.length,
      results,
      estimate: { perModelEur, totalEur },
    }),
  );
  console.log(`Report written to ${file}`);
  return { results, file };
}
