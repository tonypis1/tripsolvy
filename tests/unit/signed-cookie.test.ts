import { describe, expect, it } from "vitest";
import { readSignedCookie, signCookie } from "@/server/signed-cookie";

const SECRET = "test-secret";

describe("signed cookies", () => {
  it("round-trips a signed value", () => {
    const raw = signCookie("ABC123", SECRET);
    expect(raw.startsWith("ABC123.")).toBe(true);
    expect(readSignedCookie(raw, SECRET)).toBe("ABC123");
  });

  it("returns null for a tampered value", () => {
    const raw = signCookie("ABC123", SECRET);
    const [, signature] = raw.split(".");
    expect(readSignedCookie(`ABC124.${signature}`, SECRET)).toBeNull();
  });

  it("returns null for a tampered signature", () => {
    const raw = signCookie("ABC123", SECRET);
    const flipped = raw.endsWith("A")
      ? `${raw.slice(0, -1)}B`
      : `${raw.slice(0, -1)}A`;
    expect(readSignedCookie(flipped, SECRET)).toBeNull();
  });

  it("returns null when signed with another secret", () => {
    expect(readSignedCookie(signCookie("ABC123", "other"), SECRET)).toBeNull();
  });

  it("returns null for missing, empty or malformed input", () => {
    expect(readSignedCookie(undefined, SECRET)).toBeNull();
    expect(readSignedCookie("", SECRET)).toBeNull();
    expect(readSignedCookie("no-signature", SECRET)).toBeNull();
    expect(readSignedCookie(".abc", SECRET)).toBeNull();
    expect(readSignedCookie("ABC123.", SECRET)).toBeNull();
    expect(readSignedCookie("ABC123.short", SECRET)).toBeNull();
  });
});
