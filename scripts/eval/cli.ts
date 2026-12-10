import { isPricedModel } from "@/server/ai/prices";
import type { AiProvider } from "@/server/ai/provider";
import { AnthropicProvider } from "@/server/ai/anthropic";

export const DEFAULT_MODELS = ["claude-opus-5-5", "claude-haiku-5-5"];
export const SUITES = ["check", "now", "all"] as const;
export type Suite = (typeof SUITES)[number];

export type EvalOptions = { dryRun: boolean; models: string[] };

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** `<check|now|all> (--dry-run | --real) [--models a,b]` */
export function parseArgs(argv: string[]): EvalOptions & { suite: Suite } {
  let suite: Suite | undefined;
  let dryRun = false;
  let real = false;
  let models = DEFAULT_MODELS;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--real") real = true;
    else if (arg === "--models") {
      const value = argv[(i += 1)];
      if (!value) fail("--models needs a comma-separated list of model ids.");
      models = value.split(",").map((m) => m.trim());
    } else if (!suite && (SUITES as readonly string[]).includes(arg ?? "")) {
      suite = arg as Suite;
    } else fail(`Unknown argument: ${arg}`);
  }
  if (!suite) fail(`Pick a suite first: ${SUITES.join(" | ")}.`);
  if (dryRun === real) {
    fail(
      "Pick exactly one mode: --dry-run (free, fake provider) or --real (paid, needs ANTHROPIC_API_KEY).",
    );
  }
  for (const model of models) {
    if (!isPricedModel(model)) fail(`No price configured for model ${model}.`);
  }
  return { suite, dryRun, models };
}

/**
 * The real provider for a paid run. Reads ANTHROPIC_API_KEY from process.env directly
 * instead of importing src/env/server.ts, because that module validates the whole app
 * environment at import (database, Clerk, ...) and a dry run must work with none of it.
 * The key is only used to build the same AnthropicProvider the app uses.
 */
export function realProvider(): AiProvider {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    fail(
      "A real run needs ANTHROPIC_API_KEY in the environment. Not set; stopping.",
    );
  }
  return new AnthropicProvider({ apiKey });
}

export function evalDate(): string {
  return new Date().toISOString().slice(0, 10);
}
