import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Loads `src/server/ai/prompts/<name>.v<N>.md`. The returned `version` ("check.v1") is
 * stored with every result so a verdict can be traced to the prompt that produced it.
 * Prompts are immutable once released: change a prompt by adding a new version.
 */
export function loadPrompt(
  name: "check" | "now",
  version: number,
): { text: string; version: string } {
  if (!Number.isInteger(version) || version < 1) {
    throw new Error(`Invalid prompt version: ${version}`);
  }
  const label = `${name}.v${version}`;
  const file = join(
    process.cwd(),
    "src",
    "server",
    "ai",
    "prompts",
    `${label}.md`,
  );
  return { text: readFileSync(file, "utf8").trim(), version: label };
}
