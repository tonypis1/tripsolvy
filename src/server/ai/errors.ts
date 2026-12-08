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

export type AiUnavailableReason =
  | "not_configured"
  | "auth"
  | "rate_limit"
  | "bad_request"
  | "server"
  | "timeout"
  | "aborted"
  | "network"
  | "unknown";

/**
 * No key configured, or the provider could not be reached or answered with an error.
 * `reason` (and the HTTP `status`, when there is one) say why, without any SDK text, so a
 * rejected request (bad_request) is distinguishable from an outage.
 */
export class AiUnavailableError extends Error {
  readonly reason: AiUnavailableReason;
  readonly status: number | undefined;

  constructor(
    reason: AiUnavailableReason = "unknown",
    status?: number,
    message = "The AI provider is unavailable",
  ) {
    super(message);
    this.name = "AiUnavailableError";
    this.reason = reason;
    this.status = status;
  }
}
