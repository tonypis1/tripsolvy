import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Clerk moves between the steps of <SignUp> and <SignIn> through one global navigation
// object that every mounted ClerkProvider overwrites. Next keeps the previous route tree
// mounted but hidden (cacheComponents), so with one provider per section the hidden one can
// own that object: the step change never resolves and the form spins forever. One provider,
// in a layout shared by all the app-facing sections, avoids it.
const appDir = path.join(process.cwd(), "src", "app");

const files = readdirSync(appDir, { recursive: true, encoding: "utf8" })
  .map((file) => file.split(path.sep).join("/"))
  .filter((file) => file.endsWith(".tsx"));

describe("Clerk provider placement", () => {
  it("is mounted by one shared layout only", () => {
    const mounting = files.filter((file) =>
      readFileSync(path.join(appDir, file), "utf8").includes("<AuthProvider"),
    );
    expect(mounting).toEqual(["[locale]/(clerk)/layout.tsx"]);
  });

  it.each(["app", "sign-in", "sign-up"])(
    "covers every page of /%s",
    (section) => {
      const pages = files.filter(
        (file) =>
          file.endsWith("page.tsx") && file.split("/").includes(section),
      );
      expect(pages.length).toBeGreaterThan(0);
      for (const page of pages) {
        expect(page.startsWith(`[locale]/(clerk)/${section}/`)).toBe(true);
      }
    },
  );
});
