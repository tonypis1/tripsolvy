import { describe, expect, it } from "vitest";
import { parseFxNote } from "@/lib/fx-note";

describe("parseFxNote", () => {
  it("reads a converted-currency note", () => {
    expect(parseFxNote("fx:USD:2026-12-08")).toEqual({
      kind: "converted",
      currency: "USD",
      rateDate: "2026-12-08",
    });
  });

  it("reads an unknown-currency note", () => {
    expect(parseFxNote("fx_unknown:XYZ")).toEqual({
      kind: "unknown",
      currency: "XYZ",
    });
  });

  it("ignores anything else", () => {
    expect(parseFxNote(undefined)).toBeNull();
    expect(parseFxNote("fx:USD")).toBeNull();
    expect(parseFxNote("hello")).toBeNull();
  });
});
