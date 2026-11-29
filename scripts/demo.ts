// One command for the demo laptop (npm start): stops any old tunnel and server on the port, starts a Cloudflare quick tunnel, starts the connector with
// sign-in pointed at the tunnel's public address, checks it, and prints what to paste into Claude.
// Ctrl+C stops both. Usage: node scripts/demo.ts [--reset] [--dry-run]
//   --reset    clear saved items, unlocked vouchers, signals and sign-ins first
//   --dry-run  skip the tunnel and run sign-in on http://localhost:8787 (for checking the setup)
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = Number(process.env.PORT ?? 8787);
const dryRun = process.argv.includes("--dry-run");
const children: ChildProcess[] = [];
const stop = () => { for (const c of children) c.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

// Free the port (and, unless dry-running, stop any old tunnel) so a restart always works.
function freeUp() {
  if (!dryRun) spawnSync("pkill", ["-f", "cloudflared"]);
  const pids = spawnSync("lsof", ["-ti", `tcp:${PORT}`], { encoding: "utf8" }).stdout.split("\n").filter(Boolean);
  for (const pid of pids) spawnSync("kill", [pid]);
  if (pids.length) spawnSync("sleep", ["1"]);
}
freeUp();

if (process.argv.includes("--reset")) {
  for (const f of ["users", "signals.jsonl", "auth.json"]) rmSync(join(ROOT, "runtime", f), { recursive: true, force: true });
  console.log("Cleared demo state.");
}

async function startTunnel(): Promise<string> {
  const cf = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`], { stdio: ["ignore", "pipe", "pipe"] });
  children.push(cf);
  cf.on("error", () => { console.error("cloudflared not found. Install it with: brew install cloudflared"); stop(); });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("No tunnel address after 45 seconds")), 45000);
    const onData = (d: Buffer) => {
      const m = String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) { clearTimeout(timer); resolve(m[0]); }
    };
    cf.stdout!.on("data", onData);
    cf.stderr!.on("data", onData);
  });
}

async function startServer(publicUrl: string) {
  const srv = spawn(process.execPath, [join(ROOT, "index.ts")], { env: { ...process.env, PORT: String(PORT), PUBLIC_URL: publicUrl }, stdio: ["ignore", "pipe", "inherit"] });
  children.push(srv);
  await new Promise<void>((ok) => srv.stdout!.on("data", (d) => { process.stdout.write(`[server] ${d}`); if (String(d).includes("listening")) ok(); }));
}

async function waitReachable(url: string) {
  for (let i = 0; i < 20; i++) {
    try {
      const r = await fetch(`${url}/.well-known/oauth-protected-resource/mcp`);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

const publicUrl = dryRun ? `http://localhost:${PORT}` : await startTunnel();
await startServer(publicUrl);
const ok = await waitReachable(publicUrl);

console.log(`
============================================================
  Unloq connector is ${ok ? "live" : "starting (could not confirm from this machine yet)"}

  Paste this as the MCP server URL (ChatGPT: add custom MCP server, OAuth left empty; Claude: Add custom connector):

      ${publicUrl}/mcp

  Sign in with 9000000001 (person A) or 9000000002 (person B), OTP printed in the terminal.
  Keep this window open during the demo. Ctrl+C stops everything.
${dryRun ? "  (dry run: no tunnel, only reachable from this machine)\n" : ""}============================================================
`);
if (!ok && !dryRun) console.log("If Claude can't connect in a minute, the tunnel may still be propagating; try again shortly.");
