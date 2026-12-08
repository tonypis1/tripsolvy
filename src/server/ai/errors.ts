import type { AiUsage } from "./provider";

// Messages are fixed, generic strings: they never echo the prompt, the model output or
// an SDK message (which could contain image text or keys). Log them only via log.ts.

/** The model declined the request (policy refusal). Not retried. */
export class AiRefusalError extends Error {
  constructor(message = "The model refused the request") {
    super(message);
    this.name = "AiRefusalError";
  }
}

/** The answer was not valid for the schema. `usage` is what the failed call(s) cost. */
export class AiInvalidOutputError extends Error {
  readonly usage: AiUsage;

  constructor(usage: AiUsage, message = "The model output was not valid") {
    super(message);
    this.name = "AiInvalidOutputError";
    this.usage = usage;
  }
}

/** No key configured, or the provider could not be reached or answered with an error. */
export class AiUnavailableError extends Error {
  constructor(message = "The AI provider is unavailable") {
    super(message);
    this.name = "AiUnavailableError";
  }
}
