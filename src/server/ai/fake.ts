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
