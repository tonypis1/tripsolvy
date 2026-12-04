import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { contrastRatio } from "@/lib/contrast";

const tokensPath = fileURLToPath(
  new URL("../../src/styles/tokens.css", import.meta.url),
);
const css = readFileSync(tokensPath, "utf8");

// Returns the declarations of the first rule whose selector (whitespace
// collapsed) equals `selector`. `within` narrows the search to a text range.
function readBlock(source: string, selector: string): Record<string, string> {
  // Prettier may put each selector of a list on its own line.
  const escaped = selector
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/,\s+/g, ",\\s*");
  const rule = new RegExp(`(?:^|[}\\s])${escaped}\\s*\\{([^}]*)\\}`, "m").exec(
    source,
  );
  if (!rule?.[1]) throw new Error(`Rule not found in tokens.css: ${selector}`);
  const out: Record<string, string> = {};
  for (const m of rule[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out[m[1] as string] = (m[2] as string).trim();
  }
  return out;
}

const dark = readBlock(css, ':root, [data-theme="dark"]');
const light = readBlock(css, '[data-theme="light"]');
const mediaStart = css.indexOf("@media (prefers-color-scheme: light)");
const lightMedia = readBlock(css.slice(mediaStart), ":root:not([data-theme])");

function tok(theme: Record<string, string>, name: string): string {
  const value = theme[name];
  if (!value) throw new Error(`Missing token ${name}`);
  return value.toUpperCase();
}

describe("dark theme (Notturno) contrast", () => {
  it("uses the brand values", () => {
    expect(tok(dark, "--bg")).toBe("#0F1420");
    expect(tok(dark, "--surface")).toBe("#1A2133");
    expect(tok(dark, "--surface-2")).toBe("#232C42");
    expect(tok(dark, "--text")).toBe("#F2F4F8");
    expect(tok(dark, "--muted")).toBe("#B6C2D6");
    expect(tok(dark, "--accent")).toBe("#FF7A3D");
    expect(tok(dark, "--accent-2")).toBe("#3DD6C4");
    expect(tok(dark, "--danger")).toBe("#FF5A5F");
    expect(tok(dark, "--warning")).toBe("#FFC24B");
    expect(tok(dark, "--on-accent")).toBe("#0F1420");
  });

  const surfaces = ["--bg", "--surface", "--surface-2"];
  const texts = [
    "--text",
    "--muted",
    "--accent",
    "--accent-2",
    "--danger",
    "--warning",
  ];

  for (const fg of texts) {
    for (const bgName of surfaces) {
      it(`${fg} on ${bgName} >= 4.5`, () => {
        expect(
          contrastRatio(tok(dark, fg), tok(dark, bgName)),
        ).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it("button text on accent >= 4.5", () => {
    expect(
      contrastRatio(tok(dark, "--on-accent"), tok(dark, "--accent")),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

describe("light theme contrast", () => {
  const surfaces = ["--bg", "--surface", "--surface-2"];
  const texts = [
    "--text",
    "--muted",
    "--accent",
    "--accent-2",
    "--danger",
    "--warning",
  ];

  for (const fg of texts) {
    for (const bgName of surfaces) {
      it(`${fg} on ${bgName} >= 4.5`, () => {
        expect(
          contrastRatio(tok(light, fg), tok(light, bgName)),
        ).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it("button text on accent >= 4.5", () => {
    expect(
      contrastRatio(tok(light, "--on-accent"), tok(light, "--accent")),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("the prefers-color-scheme fallback matches the explicit light theme", () => {
    expect(lightMedia).toEqual(light);
  });
});
