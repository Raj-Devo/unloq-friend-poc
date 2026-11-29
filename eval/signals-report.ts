// Aggregates the structured need signals the connector kept (never conversation text) into
// the kind of report Unloq could give brands. Usage: node eval/signals-report.ts [results-run-dir]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const resultsRoot = resolve(new URL("results", import.meta.url).pathname);
const runDir = process.argv[2] ?? join(resultsRoot, readdirSync(resultsRoot).sort().at(-1)!);
const dataRoot = join(runDir, "data");
const rows: any[] = [];
for (const d of readdirSync(dataRoot)) {
  const f = join(dataRoot, d, "signals.jsonl");
  if (existsSync(f)) for (const line of readFileSync(f, "utf8").split("\n").filter(Boolean)) rows.push({ scenario: d, ...JSON.parse(line) });
}

const count = (key: string, flat = false) => {
  const m = new Map<string, number>();
  for (const r of rows) {
    const vals = flat ? (r[key] ?? []) : [r[key]];
    for (const v of vals) if (v != null) m.set(String(v), (m.get(String(v)) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

console.log(`Signals from ${runDir}\n${rows.length} tool calls across ${new Set(rows.map((r) => r.scenario)).size} conversations\n`);
console.log("Example of exactly what is stored per call:\n" + JSON.stringify(rows[0], null, 2) + "\n");
for (const [label, key, flat] of [["Tools", "tool", false], ["Categories", "categories", true], ["Occasions", "occasion", false], ["Recipients", "recipient", false]] as const) {
  console.log(`${label}: ${count(key, flat).map(([k, n]) => `${k} ${n}`).join(", ") || "none"}`);
}
const deadlines = rows.filter((r) => r.needed_in_days != null).map((r) => r.needed_in_days);
console.log(`Needed within (days): ${deadlines.join(", ") || "none"}`);
const budgets = rows.filter((r) => r.budget_inr).map((r) => r.budget_inr);
console.log(`Budgets stated (INR): ${budgets.join(", ") || "none"}`);
const empty = rows.filter((r) => r.results === 0 && r.tool === "find_deals");
console.log(`Needs with no matching offer (sales leads): ${empty.map((r) => `${(r.categories ?? []).join("+")}${r.occasion ? `/${r.occasion}` : ""}`).join(", ") || "none"}`);
