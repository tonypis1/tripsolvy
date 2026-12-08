import { describe, expect, it } from "vitest";
import { isApiPath, needsClerk } from "@/server/auth/paths";

describe("needsClerk", () => {
  it.each([
    "/",
    "/en",
    "/it/pricing",
    "/en/faq",
    "/en/privacy",
    "/it/waitlist/confirm",
    "/en/application",
    "/en/apps",
    "/nope.txt",
  ])("is false for the public page %s", (path) => {
    expect(needsClerk(path)).toBe(false);
  });

  it.each([
    "/it/app",
    "/en/app/trip/1",
    "/en/sign-in",
    "/en/sign-in/xyz",
    "/it/sign-up",
    "/en/invite/abc",
    "/api/check",
    "/api/health",
    "/api",
  ])("is true for %s", (path) => {
    expect(needsClerk(path)).toBe(true);
  });

  it("matches only real /api paths", () => {
    expect(isApiPath("/api/health")).toBe(true);
    expect(isApiPath("/apiary")).toBe(false);
    expect(isApiPath("/en/api")).toBe(false);
  });
});
