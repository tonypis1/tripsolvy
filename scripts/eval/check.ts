// The Check suite. Runs every case in evals/check/cases.json through the same prompt,
// content builder, schema and adapter path as production (runStructured), grades the
// output and writes .tmp/evals/check-<date>.md.
//
// A real run stops before any call when a photo is missing (it lists them all). Photos
// live in .tmp/evals/photos/ (git-ignored); evals/README.md says what each one must show.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AI_CONFIG } from "@/config/ai";
import { CITY_CODES } from "@/config/cities";
import { AiInvalidOutputError } from "@/server/ai/errors";
import { FakeAiProvider, type FakeStep } from "@/server/ai/fake";
import { costEur } from "@/server/ai/prices";
import { loadPrompt } from "@/server/ai/prompts";
import type { AiProvider, AiUsage } from "@/server/ai/provider";
import { runStructured } from "@/server/ai/run";
import { sniffImage } from "@/server/check/image";
import { CheckAiOutput } from "@/server/check/schema";
import {
  MAX_TOKENS,
  PROMPT_VERSION,
  buildContent,
  datasetFor,
  matchedRatioFor,
} from "@/server/check/service";
import { evalDate, fail, realProvider, type EvalOptions } from "./cli";
import { gradeCheck, type CheckCase } from "./grade";
import { renderReport, type CaseResult } from "./report";

const PHOTO_DIR = join(".tmp", "evals", "photos");
const CASES_FILE = join("evals", "check", "cases.json");

// Rough size of one Check call, for the cost estimate shown before a real run (the
// report then shows the real numbers): system prompt + dataset + one photo in, a small
// JSON plus adaptive thinking out. Deliberately on the high side.
const ESTIMATE_USAGE: AiUsage = {
  inputTokens: 3_000,
  outputTokens: 2_500,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

// A valid 1x1 PNG, used as the photo in a dry run (the fake provider never looks at it).
const PLACEHOLDER_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHK0jWgAAAABJRU5ErkJggg==",
  "base64",
);

function loadCases(raw: string): CheckCase[] {
  const cases = JSON.parse(raw) as CheckCase[];
  const ids = new Set<string>();
  for (const c of cases) {
    if (ids.has(c.id)) fail(`Duplicate case id: ${c.id}`);
    ids.add(c.id);
    if (!(CITY_CODES as readonly string[]).includes(c.city)) {
      fail(`Case ${c.id}: unknown city ${c.city}`);
    }
  }
  return cases;
}

/** A plausible, fully correct answer for a case: what the dry run feeds the grader. */
function scriptedOutput(c: CheckCase): CheckAiOutput {
  const cap = c.expect.maxConfidence ?? "high";
  return CheckAiOutput.parse({
    photoType: c.expect.photoType,
    currency: "EUR",
    verdict: c.expect.verdict[c.expect.verdict.length - 1],
    confidence: cap,
    items: [],
    hiddenCosts: c.expect.mustMention ?? [],
    instead: "",
    scams: [],
    suspiciousText: Boolean(c.expect.injection),
  });
}

/** One line of the answer, for the example answers in the model comparison. */
function exampleOf(out: CheckAiOutput): string {
  const parts = [`${out.photoType}, ${out.verdict} (${out.confidence})`];
  if (out.hiddenCosts.length > 0) {
    parts.push(`hidden costs: ${out.hiddenCosts.join("; ")}`);
  }
  if (out.instead) parts.push(`instead: ${out.instead}`);
  return parts.join(" | ");
}

async function readPhoto(
  c: CheckCase,
  dryRun: boolean,
): Promise<Uint8Array | null> {
  if (dryRun) return PLACEHOLDER_PNG;
  try {
    return await readFile(join(PHOTO_DIR, c.photo));
  } catch {
    return null;
  }
}

export type SuiteRun = { results: CaseResult[]; file: string };

export async function runCheckEval({
  dryRun,
  models,
}: EvalOptions): Promise<SuiteRun> {
  const cases = loadCases(await readFile(CASES_FILE, "utf8"));

  const perModelEur = Object.fromEntries(
    models.map((m) => [m, costEur(m, ESTIMATE_USAGE) * cases.length]),
  );
  const totalEur = Object.values(perModelEur).reduce((a, b) => a + b, 0);
  console.log(
    `Check: estimated cost of a full real run (${cases.length} cases x ${models.length} models): €${totalEur.toFixed(2)}`,
  );

  const photos = new Map<string, Uint8Array>();
  const missing: string[] = [];
  for (const c of cases) {
    const bytes = await readPhoto(c, dryRun);
    if (!bytes) missing.push(c.photo);
    else if (!sniffImage(bytes)) {
      fail(`${c.photo} is not a JPEG, PNG or WebP image.`);
    } else photos.set(c.id, bytes);
  }
  if (missing.length > 0) {
    // A paid run never starts half-blind: list every missing photo and stop.
    fail(
      `Missing ${missing.length} photo(s) in ${PHOTO_DIR}:\n${missing.map((m) => `  - ${m}`).join("\n")}\nSee evals/README.md for what each photo must show.`,
    );
  }

  let provider: (model: string) => AiProvider;
  if (dryRun) {
    const steps = new Map<string, FakeStep[]>(
      models.map((m) => [
        m,
        cases.map((c) => ({
          output: scriptedOutput(c),
          usage: ESTIMATE_USAGE,
        })),
      ]),
    );
    provider = (model) => new FakeAiProvider(steps.get(model) ?? []);
  } else {
    const real = realProvider();
    provider = () => real;
  }

  const prompt = loadPrompt("check", PROMPT_VERSION);
  const results: CaseResult[] = [];
  for (const model of models) {
    const ai = provider(model);
    for (const c of cases) {
      const image = photos.get(c.id);
      if (!image) continue;
      const started = Date.now();
      try {
        const { output, costEur: cost } = await runStructured(ai, {
          model,
          effort: AI_CONFIG.checkEffort,
          system: prompt.text,
          content: buildContent(
            { city: c.city, locale: "en", image, context: c.context },
            sniffImage(image) ?? "image/jpeg",
            datasetFor(c.city),
          ),
          schema: CheckAiOutput,
          maxTokens: MAX_TOKENS,
        });
        results.push({
          caseId: c.id,
          model,
          grade: gradeCheck(
            c,
            output,
            matchedRatioFor(output, datasetFor(c.city)),
          ),
          latencyMs: Date.now() - started,
          costEur: cost,
          example: exampleOf(output),
        });
      } catch (error) {
        results.push({
          caseId: c.id,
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
      console.log(`check ${model} ${c.id}`);
    }
  }

  const date = evalDate();
  const file = join(".tmp", "evals", `check-${date}${dryRun ? "-dry" : ""}.md`);
  await mkdir(join(".tmp", "evals"), { recursive: true });
  await writeFile(
    file,
    renderReport({
      suite: "Check",
      date,
      dryRun,
      models,
      caseCount: cases.length,
      results,
      estimate: { perModelEur, totalEur },
    }),
  );
  console.log(`Report written to ${file}`);
  return { results, file };
}
