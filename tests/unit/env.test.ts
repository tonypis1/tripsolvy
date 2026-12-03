import { describe, expect, it } from "vitest";
import { EnvError, parseEnv } from "@/env";

describe("parseEnv", () => {
  it("returns the validated values for a valid source", () => {
    const result = parseEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "https://example.com",
    });
    expect(result.NODE_ENV).toBe("production");
    expect(result.NEXT_PUBLIC_SITE_URL).toBe("https://example.com");
  });

  it("throws an EnvError naming the missing NEXT_PUBLIC_SITE_URL", () => {
    let error: unknown;
    try {
      parseEnv({ NODE_ENV: "production" });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(EnvError);
    const envError = error as EnvError;
    expect(envError.variables).toEqual(["NEXT_PUBLIC_SITE_URL"]);
    expect(envError.message).toContain("NEXT_PUBLIC_SITE_URL");
  });

  it("throws an EnvError when NEXT_PUBLIC_SITE_URL is not a URL", () => {
    let error: unknown;
    try {
      parseEnv({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "not a url" });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(EnvError);
    expect((error as EnvError).variables).toContain("NEXT_PUBLIC_SITE_URL");
    expect((error as EnvError).message).toContain("NEXT_PUBLIC_SITE_URL");
  });
});
