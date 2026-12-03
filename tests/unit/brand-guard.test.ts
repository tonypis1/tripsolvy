import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { findBrandLiterals } from "./brand-guard";

const srcDir = join(process.cwd(), "src");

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
      path: relative(process.cwd(), full).split("\\").join("/"),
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
