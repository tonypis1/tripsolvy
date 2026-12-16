import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logError, logWarn } from "@/server/log";
import {
  keepAlive,
  setErrorReporter,
  type ErrorReport,
} from "@/server/monitoring/report";

// Errors the app handles itself (a failed Check, a Stripe webhook, an email) go through
// logError. With Sentry on they are reported too, under the same rule as the log line:
// the error's own message never leaves, only its name, its code and where it happened.

const CONTEXT = Symbol.for("@vercel/request-context");
let reports: ErrorReport[];

beforeEach(() => {
  reports = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setErrorReporter(null);
  Reflect.deleteProperty(globalThis, CONTEXT);
  vi.restoreAllMocks();
});

describe("logError with a reporter", () => {
  it("reports where it failed, the error name and its code", () => {
    setErrorReporter((report) => reports.push(report));
    const error = Object.assign(new TypeError("boom"), { code: "57P01" });
    logError("check", "request failed", error);

    expect(reports).toHaveLength(1);
    expect(reports[0]!.scope).toBe("check");
    expect(reports[0]!.error.name).toBe("TypeError");
    expect(reports[0]!.error.message).toBe(
      "[check] request failed: TypeError (57P01)",
    );
    expect(reports[0]!.fingerprint).toEqual([
      "check",
      "request failed",
      "TypeError (57P01)",
    ]);
  });

  it("keeps the stack frames but not the message or the cause", () => {
    setErrorReporter((report) => reports.push(report));
    const secret = "Failed query for ada@example.com\n    at Via Roma 1";
    const error = new Error(secret, { cause: new Error("private cause") });
    logError("billing", "webhook failed", error);

    const sent = reports[0]!.error;
    expect(sent.stack).toContain("error-report.test.ts");
    expect(sent.stack).not.toContain("ada@example.com");
    expect(sent.stack).not.toContain("Via Roma");
    expect(sent.cause).toBeUndefined();
  });

  it("reports a value that is not an error", () => {
    setErrorReporter((report) => reports.push(report));
    logError("billing", "webhook called without a secret", null);
    expect(reports[0]!.error.message).toBe(
      "[billing] webhook called without a secret: UnknownError",
    );
  });

  it("still logs, and never throws, when the reporter fails", () => {
    setErrorReporter(() => {
      throw new Error("sentry down");
    });
    expect(() => logError("email", "receipt failed", null)).not.toThrow();
    expect(console.error).toHaveBeenCalledWith(
      "[email] receipt failed: UnknownError",
    );
  });

  it("does not report warnings: a fallback took over", () => {
    setErrorReporter((report) => reports.push(report));
    logWarn("places", "using Overpass", new Error("x"));
    expect(reports).toHaveLength(0);
  });
});

describe("keepAlive", () => {
  it("asks Vercel to wait for the report before freezing the function", () => {
    const waitUntil = vi.fn();
    Reflect.set(globalThis, CONTEXT, { get: () => ({ waitUntil }) });
    const task = Promise.resolve(true);
    keepAlive(task);
    expect(waitUntil).toHaveBeenCalledOnce();
  });

  it("does nothing elsewhere", () => {
    expect(() => keepAlive(Promise.resolve(true))).not.toThrow();
  });
});
