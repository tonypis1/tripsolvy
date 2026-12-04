import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { findBrandLiterals } from "./brand-guard";

// Derive the repo root from this file, not from the process working directory.
const root = fileURLToPath(new URL("../../", import.meta.url));
const srcDir = join(root, "src");

function collectSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return collectSourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe("brand guard", () => {
  it("flags brand literals outside src/config/brand.ts (scanner works)", () => {
    const result = findBrandLiterals([
      { path: "src/app/page.tsx", content: 'const x = "TripSolvy";' },
      { path: "src/config/brand.ts", content: 'name: "TripSolvy"' },
    ]);
    expect(result).toEqual(["src/app/page.tsx"]);
  });

  it("finds no brand literals in src/ outside src/config/brand.ts", () => {
    const files = collectSourceFiles(srcDir).map((full) => ({
      path: relative(root, full).split("\\").join("/"),
      content: readFileSync(full, "utf8"),
    }));
    expect(files.length).toBeGreaterThan(0);
    expect(files.map((f) => f.path)).toContain("src/config/brand.ts");
    const offenders = findBrandLiterals(files);
    expect(
      offenders,
      `Brand literal found in: ${offenders.join(", ")}. Use brand.name from src/config/brand.ts`,
    ).toEqual([]);
  });
});
