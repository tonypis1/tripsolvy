import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { register } from "@/instrumentation";
import { logError } from "@/server/log";
import { setErrorReporter } from "@/server/monitoring/report";

// Only the SDK is replaced, so that nothing is sent.
const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  flush: vi.fn(async () => true),
}));
vi.mock("@sentry/nextjs", () => sdk);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  setErrorReporter(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("register", () => {
  it("sends handled errors to Sentry when a DSN is set", async () => {
    vi.stubEnv("SENTRY_DSN", "https://k@o1.ingest.de.sentry.io/1");
    await register();
    logError("check", "request failed", new TypeError("private"));

    expect(sdk.init).toHaveBeenCalledOnce();
    expect(sdk.captureException).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        message: "[check] request failed: TypeError",
      }),
      {
        tags: { scope: "check" },
        fingerprint: ["check", "request failed", "TypeError"],
      },
    );
    expect(sdk.flush).toHaveBeenCalledOnce();
  });

  it("starts nothing without a DSN", async () => {
    vi.stubEnv("SENTRY_DSN", "");
    await register();
    logError("check", "request failed", new TypeError("private"));

    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.captureException).not.toHaveBeenCalled();
  });
});
