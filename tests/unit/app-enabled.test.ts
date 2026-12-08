import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ BETA_APP_ENABLED: "false" }));

vi.mock("@/env/server", () => ({ serverEnv: env }));

import { assertAppEnabled } from "@/server/app-enabled";

describe("assertAppEnabled", () => {
  beforeEach(() => {
    env.BETA_APP_ENABLED = "false";
  });

  it("calls notFound() while the flag is off", () => {
    expect(() => assertAppEnabled()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it("passes when the flag is on", () => {
    env.BETA_APP_ENABLED = "true";
    expect(() => assertAppEnabled()).not.toThrow();
  });
});
