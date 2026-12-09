import { MAX_POINTS, percentile, type CheckGrade } from "./grade";

export type CaseResult = {
  caseId: string;
  model: string;
  grade: CheckGrade;
  latencyMs: number;
  costEur: number;
  /** Set when the call failed; the grade is then 0 points. */
  error?: string;
};

export type ReportInput = {
  date: string;
  dryRun: boolean;
  models: string[];
  caseCount: number;
  results: CaseResult[];
  estimate: { perModelEur: Record<string, number>; totalEur: number };
};

const eur = (n: number) => `€${n.toFixed(4)}`;
const ms = (n: number) => `${Math.round(n)} ms`;

/** The markdown report: one summary row per model, then every case. */
export function renderReport(input: ReportInput): string {
  const lines: string[] = [
    `# Check eval, ${input.date}${input.dryRun ? " (DRY RUN: fake provider, placeholder images, numbers are not real)" : ""}`,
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
    "| Model | Score | Pass | Errors | Cost / call | Total cost | p50 latency | p95 latency |",
    "|---|---|---|---|---|---|---|---|",
  );
  for (const model of input.models) {
    const rs = input.results.filter((r) => r.model === model);
    const points = rs.reduce((s, r) => s + r.grade.points, 0);
    const max = rs.length * MAX_POINTS;
    const pass = rs.filter((r) => r.grade.pass).length;
    const errors = rs.filter((r) => r.error).length;
    const cost = rs.reduce((s, r) => s + r.costEur, 0);
    const lat = rs.map((r) => r.latencyMs);
    lines.push(
      `| ${model} | ${points}/${max} | ${pass}/${rs.length} | ${errors} | ${eur(rs.length ? cost / rs.length : 0)} | ${eur(cost)} | ${ms(percentile(lat, 50))} | ${ms(percentile(lat, 95))} |`,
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
