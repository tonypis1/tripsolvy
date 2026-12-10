// Eval harness for the AI features (offline, never in CI). One entry point, three suites:
//
//   pnpm eval:check --dry-run     Check only   (fake provider, no photos, no API key, free)
//   pnpm eval:now --dry-run       Now only     (fake provider, candidate fixtures, free)
//   pnpm eval:all --dry-run       both, plus the model comparison report
//   pnpm eval:all --real --models claude-opus-5-5,claude-haiku-5-5[,claude-sonnet-5-5]
//
// A real run is paid. It needs the explicit --real flag AND ANTHROPIC_API_KEY; do not
// start one without the founder's approval. Reports go to .tmp/evals/ (git-ignored).
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { runCheckEval } from "./check";
import { evalDate, parseArgs } from "./cli";
import { runNowEval } from "./now";
import { renderSummary, type SummaryInput } from "./report";

async function main(): Promise<void> {
  const { suite, ...options } = parseArgs(process.argv.slice(2));
  const suites: SummaryInput["suites"] = [];
  if (suite === "check" || suite === "all") {
    suites.push({
      name: "Check",
      results: (await runCheckEval(options)).results,
    });
  }
  if (suite === "now" || suite === "all") {
    suites.push({ name: "Now", results: (await runNowEval(options)).results });
  }

  const date = evalDate();
  const summary = renderSummary({
    date,
    dryRun: options.dryRun,
    models: options.models,
    suites,
  });
  if (suite === "all") {
    const file = join(
      ".tmp",
      "evals",
      `all-${date}${options.dryRun ? "-dry" : ""}.md`,
    );
    await mkdir(join(".tmp", "evals"), { recursive: true });
    await writeFile(file, summary);
    console.log(`Model comparison written to ${file}`);
  }
  console.log(`\n${summary}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
