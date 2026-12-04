import { describe, expect, it } from "vitest";

import { brand } from "@/config/brand";

describe("brand", () => {
  it("has a non-empty name", () => {
    expect(typeof brand.name).toBe("string");
    expect(brand.name.length).toBeGreaterThan(0);
  });

  it("splits the wordmark so that it rebuilds the name", () => {
    expect(brand.wordmark.lead + brand.wordmark.accent).toBe(brand.name);
    expect(brand.wordmark.accent.toLowerCase()).toBe("solvy");
  });

  it("has a well-formed primary domain", () => {
    expect(brand.domains.primary).toMatch(/^[a-z0-9-]+\.[a-z]+$/);
  });

  it("uses the founder-approved support address", () => {
    expect(brand.supportEmail).toBe("infots@tripsolvy.com");
  });

  it("uses a support email on the primary domain", () => {
    expect(brand.supportEmail.endsWith(`@${brand.domains.primary}`)).toBe(true);
  });
});
