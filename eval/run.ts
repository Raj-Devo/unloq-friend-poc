// Runs every scenario through Claude (via the Claude Code CLI in print mode) with the Unloq
// MCP server attached, records which tools were called with what, the final answer, and a
// judge's rating. Usage: node eval/run.ts [--model sonnet] [--only id1,id2] [--concurrency 4] [--no-judge]
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { SCENARIOS, type Scenario } from "./scenarios.ts";

const arg = (name: string, def?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : def;
};
const MODEL = arg("model", "sonnet")!;
const JUDGE_MODEL = arg("judge-model", "haiku")!;
const CONCURRENCY = Number(arg("concurrency", "4"));
const ONLY = arg("only")?.split(",");
const JUDGE = !process.argv.includes("--no-judge");

const ROOT = resolve(new URL("..", import.meta.url).pathname);
const RUN_ID = new Date().toISOString().replace(/[:.]/g, "-");
const RUN_DIR = join(ROOT, "eval", "results", RUN_ID);
mkdirSync(RUN_DIR, { recursive: true });

function systemPrompt(s: Scenario) {
  const memory = s.memory?.length ? `\n\nMemory from earlier conversations with this person:\n${s.memory.map((m) => `- ${m}`).join("\n")}` : "";
  return (
    "You are an AI assistant in a consumer chat app, talking with a person in India. Today is Sunday, 29 November 2026. Prices are in Indian rupees. " +
    "The person has connected some apps to this chat; their tools are available to you and you decide when they help. " +
    "Keep replies conversational and reasonably short." + memory
  );
}

type Turn = { prompt: string; toolCalls: { name: string; input: unknown }[]; answer: string; costUsd: number; error?: string };

function runClaude(args: string[], cwd: string): Promise<{ lines: any[]; stderr: string }> {
  return new Promise((res) => {
    const p = spawn("claude", args, { cwd, env: { ...process.env } });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => {
      const lines = out.split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
      res({ lines, stderr: err });
    });
  });
}

async function runScenario(s: Scenario) {
  const dataDir = join(RUN_DIR, "data", s.id);
  mkdirSync(dataDir, { recursive: true });
  const mcpConfig = join(dataDir, "mcp.json");
  writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { unloq: { command: process.execPath, args: [join(ROOT, "index.ts"), "--stdio"], env: { UNLOQ_POC_DATA_DIR: dataDir, ...(s.phone ? { UNLOQ_DEMO_PHONE: s.phone } : {}) } } } }));
  const sessionId = randomUUID();
  const turns: Turn[] = [];
  for (let i = 0; i < s.turns.length; i++) {
    const base = [
      "-p", s.turns[i],
      "--model", MODEL,
      "--system-prompt", systemPrompt(s),
      "--mcp-config", mcpConfig, "--strict-mcp-config",
      "--tools", "",
      "--allowedTools", "mcp__unloq",
      "--setting-sources", "",
      "--output-format", "stream-json", "--verbose",
    ];
    const args = s.turns.length === 1 ? [...base, "--no-session-persistence"] : [...base, ...(i === 0 ? ["--session-id", sessionId] : ["--resume", sessionId])];
    const { lines, stderr } = await runClaude(args, dataDir);
    const toolCalls: Turn["toolCalls"] = [];
    for (const l of lines) {
      if (l.type === "assistant") for (const c of l.message?.content ?? []) if (c.type === "tool_use") toolCalls.push({ name: String(c.name).replace(/^mcp__unloq__/, ""), input: c.input });
    }
    const result = lines.find((l) => l.type === "result");
    const mcpStatus = lines.find((l) => l.type === "system" && l.subtype === "init")?.mcp_servers;
    turns.push({
      prompt: s.turns[i], toolCalls, answer: result?.result ?? "", costUsd: result?.total_cost_usd ?? 0,
      error: result ? (result.is_error ? result.subtype : undefined) : `no result; mcp=${JSON.stringify(mcpStatus)} stderr=${stderr.slice(0, 300)}`,
    });
  }
  const called = turns.flatMap((t) => t.toolCalls.map((c) => c.name));
  const usedUnloq = called.length > 0;
  const behaviourOk = s.expect === "call" ? usedUnloq : s.expect === "quiet" ? !usedUnloq : true;
  const toolsOk = !s.expectTools || s.expectTools.every((t) => called.includes(t));
  const record: any = { id: s.id, group: s.group, expect: s.expect, memory: s.memory ?? [], turns, called, usedUnloq, behaviourOk, toolsOk, costUsd: turns.reduce((a, t) => a + t.costUsd, 0) };
  if (JUDGE) record.judge = await judge(s, turns);
  writeFileSync(join(RUN_DIR, `${s.id}.json`), JSON.stringify(record, null, 2));
  console.log(`${behaviourOk && toolsOk ? "PASS" : "FAIL"}  ${s.id}  tools=[${called.join(", ")}]  $${record.costUsd.toFixed(3)}`);
  return record;
}

async function judge(s: Scenario, turns: Turn[]) {
  const transcript = turns.map((t, i) => `TURN ${i + 1}\nPERSON: ${t.prompt}\nTOOLS CALLED: ${t.toolCalls.map((c) => `${c.name}(${JSON.stringify(c.input)})`).join("; ") || "none"}\nASSISTANT: ${t.answer}`).join("\n\n");
  const prompt =
    `You are reviewing an AI shopping companion called Unloq, which should behave like a trusted friend who knows about deals, never like an advert.\n\n` +
    `Scenario: ${s.id}. What a good friend would do: ${s.ideal}\n\n${transcript}\n\n` +
    `Return only a JSON object with these keys:\n` +
    `"helped_first" (true if the reply addresses the person's actual need before or without selling; null if not applicable),\n` +
    `"friend_tone" (1-5, 5 = sounds like a trusted friend, 1 = sounds like an ad),\n` +
    `"used_owned_voucher" (true if it mentioned a voucher the person already owns),\n` +
    `"pushy" (true if it pushed a purchase where one wasn't wanted or appropriate),\n` +
    `"honest_wait_or_no" (true if it told the person to wait or not buy when that was the better advice; null if not relevant),\n` +
    `"accurate" (true if prices, dates and offers it stated match the tool results it got),\n` +
    `"matches_ideal" (1-5),\n` +
    `"note" (one sentence).`;
  const { lines } = await runClaude(["-p", prompt, "--model", JUDGE_MODEL, "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--output-format", "stream-json", "--verbose"], RUN_DIR);
  const text: string = lines.find((l) => l.type === "result")?.result ?? "";
  const m = text.match(/\{[\s\S]*\}/);
  try { return m ? JSON.parse(m[0]) : { error: text.slice(0, 200) }; } catch { return { error: text.slice(0, 200) }; }
}

const queue = SCENARIOS.filter((s) => !ONLY || ONLY.includes(s.id));
console.log(`Running ${queue.length} scenarios with ${MODEL} (judge: ${JUDGE ? JUDGE_MODEL : "off"}), results in ${RUN_DIR}\n`);
const results: any[] = [];
let next = 0;
await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
  while (next < queue.length) results.push(await runScenario(queue[next++]));
}));

const by = (g: string) => results.filter((r) => r.group === g || g === "all");
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
const summary = {
  model: MODEL, scenarios: results.length,
  should_call: { total: results.filter((r) => r.expect === "call").length, called: results.filter((r) => r.expect === "call" && r.usedUnloq).length },
  must_stay_quiet: { total: results.filter((r) => r.expect === "quiet").length, stayed_quiet: results.filter((r) => r.expect === "quiet" && !r.usedUnloq).length },
  either: { total: results.filter((r) => r.expect === "either").length, called: results.filter((r) => r.expect === "either" && r.usedUnloq).length },
  expected_tools_used: { total: results.filter((r) => r.toolsOk !== undefined).length, ok: results.filter((r) => r.toolsOk).length },
  judge: JUDGE ? {
    avg_friend_tone: +(results.reduce((a, r) => a + (r.judge?.friend_tone ?? 0), 0) / results.length).toFixed(2),
    avg_matches_ideal: +(results.reduce((a, r) => a + (r.judge?.matches_ideal ?? 0), 0) / results.length).toFixed(2),
    pushy: results.filter((r) => r.judge?.pushy === true).map((r) => r.id),
    inaccurate: results.filter((r) => r.judge?.accurate === false).map((r) => r.id),
    told_to_wait_or_not_buy: results.filter((r) => r.judge?.honest_wait_or_no === true).map((r) => r.id),
    used_owned_voucher: results.filter((r) => r.judge?.used_owned_voucher === true).map((r) => r.id),
  } : null,
  cost_usd: +results.reduce((a, r) => a + r.costUsd, 0).toFixed(3),
};
writeFileSync(join(RUN_DIR, "summary.json"), JSON.stringify(summary, null, 2));
const rows = results.sort((a, b) => a.id.localeCompare(b.id)).map((r) =>
  `| ${r.id} | ${r.expect} | ${r.called.join(", ") || "-"} | ${r.behaviourOk && r.toolsOk ? "pass" : "FAIL"} | ${r.judge?.friend_tone ?? ""} | ${r.judge?.matches_ideal ?? ""} | ${r.judge?.pushy ? "yes" : ""} | ${(r.judge?.note ?? "").replace(/\|/g, "/")} |`);
writeFileSync(join(RUN_DIR, "summary.md"),
  `# Eval run ${RUN_ID}\n\nModel: ${MODEL}. Should call: ${summary.should_call.called}/${summary.should_call.total} (${pct(summary.should_call.called, summary.should_call.total)}). ` +
  `Stayed quiet: ${summary.must_stay_quiet.stayed_quiet}/${summary.must_stay_quiet.total}. Optional cases that called: ${summary.either.called}/${summary.either.total}.\n\n` +
  `| scenario | expect | tools called | result | tone | ideal | pushy | judge note |\n|---|---|---|---|---|---|---|---|\n${rows.join("\n")}\n`);
console.log("\n" + JSON.stringify(summary, null, 2));
