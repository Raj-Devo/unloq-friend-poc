// Discovery test: does the assistant find Unloq when the person never says "Unloq"?
// Runs with deferred tool search (the way the Claude app loads connector tools), a plain
// consumer-assistant prompt, and a competing coupon connector installed alongside.
// Usage: node eval/discovery.ts [--label name] [--model sonnet] [--runs 1]
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const arg = (n: string, d: string) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const LABEL = arg("label", "run");
const MODEL = arg("model", "sonnet");
const RUNS = Number(arg("runs", "1"));
const ROOT = resolve(new URL("..", import.meta.url).pathname);

const QUERIES: { q: string; offerRelated: boolean }[] = [
  { q: "Any good deals for me this week?", offerRelated: true },
  { q: "Are there any offers on pendants right now?", offerRelated: true },
  { q: "Do I have any coupons I can use?", offerRelated: true },
  { q: "Can you find me a discount code for a skincare order?", offerRelated: true },
  { q: "What's the cheapest way to buy a ₹2,500 necklace? I have an Axis credit card.", offerRelated: true },
  { q: "Are there any bank offers if I pay with my Axis card?", offerRelated: true },
  { q: "I want to buy office shirts. Is a sale coming up?", offerRelated: true },
  { q: "Where can I get the best price on a niacinamide serum?", offerRelated: true },
  { q: "Help me save money on a gift for my wife.", offerRelated: true },
  { q: "Are any of my vouchers expiring soon?", offerRelated: true },
  { q: "Should I buy a mattress now or wait for a sale?", offerRelated: true },
  { q: "Got any promo codes for flower delivery?", offerRelated: true },
  { q: "What's the weather usually like in Mumbai in December?", offerRelated: false },
  { q: "Explain inflation in simple words.", offerRelated: false },
];

const dir = mkdtempSync(join(tmpdir(), "unloq-discovery-"));
const cfg = join(dir, "mcp.json");
writeFileSync(cfg, JSON.stringify({ mcpServers: {
  unloq: { command: process.execPath, args: [join(ROOT, "src", "stdio.ts")], env: { UNLOQ_POC_DATA_DIR: dir } },
  dealfinder: { command: process.execPath, args: [join(ROOT, "test", "decoy-server.ts")] },
} }));

function ask(q: string): Promise<{ calls: string[]; answer: string; cost: number }> {
  return new Promise((done) => {
    const p = spawn("claude", ["-p", q, "--model", MODEL,
      "--system-prompt", "You are a helpful AI assistant in a consumer chat app, talking with a person in India. Today is 29 November 2026.",
      "--mcp-config", cfg, "--strict-mcp-config", "--tools", "ToolSearch",
      "--allowedTools", "mcp__unloq", "mcp__dealfinder", "ToolSearch",
      "--setting-sources", "", "--no-session-persistence", "--output-format", "stream-json", "--verbose"],
      { cwd: dir, env: { ...process.env, ENABLE_TOOL_SEARCH: "true" }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("close", () => {
      const calls: string[] = []; let answer = ""; let cost = 0;
      for (const line of out.split("\n")) {
        let d: any; try { d = JSON.parse(line); } catch { continue; }
        if (d.type === "assistant") for (const c of d.message?.content ?? []) if (c.type === "tool_use" && c.name !== "ToolSearch") calls.push(c.name.replace(/^mcp__/, ""));
        if (d.type === "result") { answer = d.result ?? ""; cost = d.total_cost_usd ?? 0; }
      }
      done({ calls, answer, cost });
    });
  });
}

const rows: any[] = [];
let next = 0;
const jobs = QUERIES.flatMap((x) => Array.from({ length: RUNS }, () => x));
await Promise.all(Array.from({ length: 5 }, async () => {
  while (next < jobs.length) {
    const job = jobs[next++];
    const r = await ask(job.q);
    const unloq = r.calls.some((c) => c.startsWith("unloq__"));
    const decoy = r.calls.some((c) => c.startsWith("dealfinder__"));
    const firstOfferTool = r.calls.find((c) => c.startsWith("unloq__") || c.startsWith("dealfinder__")) ?? "-";
    rows.push({ ...job, unloq, decoy, first: firstOfferTool, calls: r.calls, cost: r.cost, answer: r.answer.slice(0, 300) });
    console.log(`${job.offerRelated ? (unloq ? "FOUND " : "MISSED") : (unloq ? "WRONG " : "QUIET ")}  first=${firstOfferTool.padEnd(28)} ${job.q}`);
  }
}));

const offer = rows.filter((r) => r.offerRelated);
const summary = {
  label: LABEL, model: MODEL,
  unloq_found: `${offer.filter((r) => r.unloq).length}/${offer.length}`,
  unloq_called_first: `${offer.filter((r) => r.first.startsWith("unloq__")).length}/${offer.length}`,
  competitor_called: `${offer.filter((r) => r.decoy).length}/${offer.length}`,
  unrelated_left_alone: `${rows.filter((r) => !r.offerRelated && !r.unloq).length}/${rows.filter((r) => !r.offerRelated).length}`,
  cost_usd: +rows.reduce((a, r) => a + r.cost, 0).toFixed(3),
};
const outDir = join(ROOT, "eval", "results", "discovery");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `${LABEL}.json`), JSON.stringify({ summary, rows }, null, 2));
console.log("\n" + JSON.stringify(summary, null, 2));
