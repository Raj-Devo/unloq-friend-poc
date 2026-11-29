// Renders the in-chat product cards in Chromium with a minimal stand-in host that speaks the
// MCP Apps postMessage protocol (ui/initialize, then ui/notifications/tool-result), and saves
// a screenshot. Usage: node test/widget-render.mjs <path-to-playwright> <out.png>
import { createRequire } from "node:module";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const [playwrightPath, outPng] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(playwrightPath);

const client = new Client({ name: "widget-test", version: "0" });
await client.connect(new StdioClientTransport({
  command: process.execPath,
  args: [new URL("../index.ts", import.meta.url).pathname, "--stdio"],
  env: { ...process.env, UNLOQ_POC_DATA_DIR: mkdtempSync(join(tmpdir(), "unloq-widget-")) },
}));
const { tools } = await client.listTools();
const deals = tools.find((t) => t.name === "find_deals");
const uri = deals._meta?.ui?.resourceUri;
const html = (await client.readResource({ uri })).contents[0].text;
const TOOL = process.env.WIDGET_TOOL ?? "find_deals";
const result = await client.callTool(TOOL === "recommend_for_me"
  ? { name: "recommend_for_me", arguments: {} }
  : { name: "find_deals", arguments: { categories: ["jewellery", "flowers_and_gifts"], needed_by: "2026-12-05" } });
await client.close();

const host = `<!doctype html><html><body style="margin:0;background:#f6f5f2;font-family:system-ui">
<div style="padding:12px;font-size:13px;color:#555">Stand-in chat host rendering ${uri}</div>
<iframe id="f" sandbox="allow-scripts" style="width:720px;height:640px;border:0"></iframe>
<script>
const f = document.getElementById("f");
const result = ${JSON.stringify(result).replace(/<\//g, "<\\/")};
window.log = [];
window.addEventListener("message", (e) => {
  if (e.source !== f.contentWindow) return;
  const m = e.data; window.log.push(m.method || ("response " + m.id));
  const send = (x) => f.contentWindow.postMessage(x, "*");
  if (m.method === "ui/initialize") {
    send({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params?.protocolVersion || "2026-01-26",
      hostInfo: { name: "stand-in-host", version: "0" }, hostCapabilities: { openLinks: {} }, hostContext: { theme: "light" } } });
  } else if (m.method === "ui/notifications/initialized") {
    send({ jsonrpc: "2.0", method: "ui/notifications/tool-result", params: result });
  } else if (m.id !== undefined && m.method) {
    send({ jsonrpc: "2.0", id: m.id, result: {} });
  }
});
f.srcdoc = ${JSON.stringify(html).replace(/<\//g, "<\\/")};
</script></body></html>`;
const hostFile = join(mkdtempSync(join(tmpdir(), "unloq-host-")), "host.html");
writeFileSync(hostFile, host);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 760, height: 700 } });
page.on("console", (m) => console.error("[console]", m.type(), m.text().slice(0, 300)));
page.on("pageerror", (e) => console.error("[pageerror]", String(e).slice(0, 300)));
await page.goto(`file://${hostFile}`);
const frame = page.frameLocator("#f");
try { await frame.locator(".card").first().waitFor({ timeout: 8000 }); } catch (e) { console.error("log:", JSON.stringify(await page.evaluate(() => window.log)), "root:", (await frame.locator("#root").innerHTML()).slice(0, 300)); await browser.close(); process.exit(1); }
const cards = await frame.locator(".card").count();
const firstPrice = await frame.locator(".card .now").first().textContent();
const buttons = await frame.locator("button[data-i]").count();
await page.screenshot({ path: outPng });
console.log(JSON.stringify({ uri, cards, buttons, firstPrice, protocol: await page.evaluate(() => window.log) }));
await browser.close();
