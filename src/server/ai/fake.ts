import { AiInvalidOutputError } from "./errors";
import type { AiGenerateArgs, AiProvider, AiUsage } from "./provider";

export type FakeStep = { output: unknown; usage?: AiUsage } | { error: Error };

const NO_USAGE: AiUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

/**
 * Scripted provider for tests and local runs: one step per call, consumed in order.
 * A step's `output` is validated against the call's schema exactly like the real adapter
 * does (a mismatch throws AiInvalidOutputError carrying the step's usage); an `error`
 * step is thrown as is. Every call's arguments are recorded in `calls`.
 */
export class FakeAiProvider implements AiProvider {
  readonly calls: AiGenerateArgs<unknown>[] = [];
  private readonly steps: FakeStep[];

  constructor(steps: readonly FakeStep[]) {
    this.steps = [...steps];
  }

  generate<T>(args: AiGenerateArgs<T>) {
    this.calls.push(args as AiGenerateArgs<unknown>);
    const step = this.steps.shift();
    if (!step) {
      return Promise.reject(
        new Error("FakeAiProvider script exhausted: no step for this call"),
      );
    }
    if ("error" in step) return Promise.reject(step.error);
    const usage = step.usage ?? NO_USAGE;
    const parsed = args.schema.safeParse(step.output);
    if (!parsed.success) {
      return Promise.reject(new AiInvalidOutputError(usage));
    }
    return Promise.resolve({
      output: parsed.data,
      usage,
      model: args.model,
    });
  }
}

/** Usage reported by every scripted step: small, fixed, so e2e budgets stay predictable. */
export const SCRIPTED_USAGE: AiUsage = {
  inputTokens: 1200,
  outputTokens: 200,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

/**
 * The provider for one request in offline e2e runs (ruling R21). In `AUTH_MODE=stub`
 * off Vercel (local and e2e only; the env schema refuses stub on Vercel) a known
 * script name (the `x-test-ai-script` header) selects a FakeAiProvider that answers
 * that output `attempts` times (so a service retry sees the same answer); otherwise,
 * and always outside stub mode, `fallback()` (the configured provider).
 */
export function selectScriptedProvider(opts: {
  authMode: "off" | "clerk" | "stub";
  onVercel: boolean;
  scriptHeader: string | null;
  fallback: () => AiProvider;
  scripts: Readonly<Record<string, unknown>>;
  attempts?: number;
}): AiProvider {
  const name = opts.scriptHeader;
  if (
    opts.authMode === "stub" &&
    !opts.onVercel &&
    name !== null &&
    Object.hasOwn(opts.scripts, name)
  ) {
    const output = opts.scripts[name];
    if (output !== undefined) {
      const step = { output, usage: SCRIPTED_USAGE };
      return new FakeAiProvider(
        Array.from({ length: opts.attempts ?? 1 }, () => step),
      );
    }
  }
  return opts.fallback();
}
