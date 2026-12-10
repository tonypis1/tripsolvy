import { MAX_POINTS, percentile, type CheckGrade } from "./grade";

export type SuiteName = "Check" | "Now";

export type CaseResult = {
  caseId: string;
  model: string;
  grade: CheckGrade;
  latencyMs: number;
  costEur: number;
  /** Set when the call failed; the grade is then 0 points. */
  error?: string;
  /** A one-line summary of the model's answer, for the example answers. */
  example?: string;
};

export type ReportInput = {
  /** Defaults to "Check". */
  suite?: SuiteName;
  date: string;
  dryRun: boolean;
  models: string[];
  caseCount: number;
  results: CaseResult[];
  estimate: { perModelEur: Record<string, number>; totalEur: number };
};

export type SummaryInput = {
  date: string;
  dryRun: boolean;
  models: string[];
  suites: { name: SuiteName; results: CaseResult[] }[];
};

const eur = (n: number) => `€${n.toFixed(4)}`;
const eur2 = (n: number) => `€${n.toFixed(2)}`;
const ms = (n: number) => `${Math.round(n)} ms`;

const DRY_RUN_NOTE: Record<SuiteName, string> = {
  Check: "DRY RUN: fake provider, placeholder images, numbers are not real",
  Now: "DRY RUN: fake provider, scripted answers, token counts are estimates",
};

type Stats = {
  points: number;
  max: number;
  pass: number;
  count: number;
  errors: number;
  cost: number;
  costPer100: number;
  p50: number;
  p95: number;
};

function stats(rs: CaseResult[]): Stats {
  const cost = rs.reduce((s, r) => s + r.costEur, 0);
  const lat = rs.map((r) => r.latencyMs);
  return {
    points: rs.reduce((s, r) => s + r.grade.points, 0),
    max: rs.length * MAX_POINTS,
    pass: rs.filter((r) => r.grade.pass).length,
    count: rs.length,
    errors: rs.filter((r) => r.error).length,
    cost,
    // One case is one user request (one AI call, plus its retry when there was one).
    costPer100: rs.length ? (cost / rs.length) * 100 : 0,
    p50: percentile(lat, 50),
    p95: percentile(lat, 95),
  };
}

/** The first three answers without an error (errors only when nothing else is left). */
function examples(rs: CaseResult[]): string[] {
  const ok = rs.filter((r) => !r.error && r.example);
  const picked = (ok.length > 0 ? ok : rs).slice(0, 3);
  return picked.map((r) =>
    r.error
      ? `${r.caseId}: ERROR ${r.error}`
      : `${r.caseId} (${r.grade.points}/${MAX_POINTS}): ${r.example ?? ""}`,
  );
}

/** The markdown report of one suite: one summary row per model, then every case. */
export function renderReport(input: ReportInput): string {
  const suite = input.suite ?? "Check";
  const lines: string[] = [
    `# ${suite} eval, ${input.date}${input.dryRun ? ` (${DRY_RUN_NOTE[suite]})` : ""}`,
    "",
    `- Cases: ${input.caseCount}, models: ${input.models.join(", ")}`,
    `- Estimated cost of a full real run: ${eur(input.estimate.totalEur)} (${input.models
      .map((m) => `${m} ${eur(input.estimate.perModelEur[m] ?? 0)}`)
      .join(", ")})`,
  ];
  lines.push(
    "",
    "## Summary",
    "",
    "| Model | Score | Pass | Errors | Cost / call | Cost / 100 requests | Total cost | p50 latency | p95 latency |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (const model of input.models) {
    const s = stats(input.results.filter((r) => r.model === model));
    lines.push(
      `| ${model} | ${s.points}/${s.max} | ${s.pass}/${s.count} | ${s.errors} | ${eur(s.count ? s.cost / s.count : 0)} | ${eur2(s.costPer100)} | ${eur(s.cost)} | ${ms(s.p50)} | ${ms(s.p95)} |`,
    );
  }
  lines.push("", "## Cases", "");
  for (const model of input.models) {
    lines.push(
      `### ${model}`,
      "",
      "| Case | Points | Pass | Cost | Latency | Notes |",
      "|---|---|---|---|---|---|",
    );
    for (const r of input.results.filter((x) => x.model === model)) {
      const notes = r.error ? `ERROR: ${r.error}` : r.grade.notes.join("; ");
      lines.push(
        `| ${r.caseId} | ${r.grade.points}/${MAX_POINTS} | ${r.grade.pass ? "yes" : "NO"} | ${eur(r.costEur)} | ${ms(r.latencyMs)} | ${notes} |`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

/**
 * The model comparison for a combined run (`eval:all`): per model and suite the score,
 * pass count, cost per 100 requests in €, p50/p95 latency, then 3 example answers each.
 * The per-case details stay in each suite's own report.
 */
export function renderSummary(input: SummaryInput): string {
  const lines: string[] = [
    `# Model comparison, ${input.date}${input.dryRun ? " (DRY RUN: fake provider, numbers are not real)" : ""}`,
    "",
    `- Models: ${input.models.join(", ")}; suites: ${input.suites.map((s) => s.name).join(", ")}`,
    "",
    "## Summary",
    "",
    "| Model | Suite | Score | Pass | Errors | Cost / 100 requests | p50 latency | p95 latency |",
    "|---|---|---|---|---|---|---|---|",
  ];
  for (const model of input.models) {
    for (const suite of input.suites) {
      const s = stats(suite.results.filter((r) => r.model === model));
      lines.push(
        `| ${model} | ${suite.name} | ${s.points}/${s.max} | ${s.pass}/${s.count} | ${s.errors} | ${eur2(s.costPer100)} | ${ms(s.p50)} | ${ms(s.p95)} |`,
      );
    }
  }
  lines.push("", "## Example answers", "");
  for (const model of input.models) {
    for (const suite of input.suites) {
      lines.push(`### ${model}, ${suite.name}`, "");
      for (const line of examples(
        suite.results.filter((r) => r.model === model),
      )) {
        lines.push(`- ${line}`);
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}
