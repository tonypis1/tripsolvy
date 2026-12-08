import { describe, expect, it } from "vitest";
import {
  ANON_COOKIE,
  INVITE_COOKIE,
  readSignedCookie,
  signCookie,
} from "@/server/signed-cookie";

const SECRET = "test-secret";
const NAME = INVITE_COOKIE;

describe("signed cookies", () => {
  it("round-trips a signed value", () => {
    const raw = signCookie(NAME, "ABC123", SECRET);
    expect(raw.startsWith("ABC123.")).toBe(true);
    expect(readSignedCookie(NAME, raw, SECRET)).toBe("ABC123");
  });

  it("returns null for a tampered value", () => {
    const raw = signCookie(NAME, "ABC123", SECRET);
    const [, signature] = raw.split(".");
    expect(readSignedCookie(NAME, `ABC124.${signature}`, SECRET)).toBeNull();
  });

  it("returns null for a tampered signature", () => {
    const raw = signCookie(NAME, "ABC123", SECRET);
    const flipped = raw.endsWith("A")
      ? `${raw.slice(0, -1)}B`
      : `${raw.slice(0, -1)}A`;
    expect(readSignedCookie(NAME, flipped, SECRET)).toBeNull();
  });

  it("returns null when signed with another secret", () => {
    expect(
      readSignedCookie(NAME, signCookie(NAME, "ABC123", "other"), SECRET),
    ).toBeNull();
  });

  it("binds the signature to the cookie name: a ts_invite value never verifies as ts_anon", () => {
    const raw = signCookie(INVITE_COOKIE, "ABC123", SECRET);
    expect(readSignedCookie(ANON_COOKIE, raw, SECRET)).toBeNull();
    expect(readSignedCookie(INVITE_COOKIE, raw, SECRET)).toBe("ABC123");
  });

  it("returns null for missing, empty or malformed input", () => {
    expect(readSignedCookie(NAME, undefined, SECRET)).toBeNull();
    expect(readSignedCookie(NAME, "", SECRET)).toBeNull();
    expect(readSignedCookie(NAME, "no-signature", SECRET)).toBeNull();
    expect(readSignedCookie(NAME, ".abc", SECRET)).toBeNull();
    expect(readSignedCookie(NAME, "ABC123.", SECRET)).toBeNull();
    expect(readSignedCookie(NAME, "ABC123.short", SECRET)).toBeNull();
  });
});
