// Product cards rendered inside the chat (MCP Apps, the shared UI standard from Anthropic and
// OpenAI). The host loads this HTML in a sandboxed iframe and passes it the find_deals result.
// The official ext-apps browser bundle is inlined so the view needs no network access.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

export const DEALS_WIDGET_URI = "ui://unloq/deals.html";

function inlineBundle() {
  const require = createRequire(import.meta.url);
  const distDir = dirname(require.resolve("@modelcontextprotocol/ext-apps"));
  let src = readFileSync(join(distDir, "app-with-deps.js"), "utf8");
  const exportAt = src.lastIndexOf("export{");
  const list = src.slice(exportAt + "export{".length, src.indexOf("}", exportAt));
  const pairs = list.split(",").map((p) => {
    const [local, name] = p.split(" as ").map((s) => s.trim());
    return `${name ?? local}:${local}`;
  });
  src = src.slice(0, exportAt) + `globalThis.McpExtApps={${pairs.join(",")}};` + src.slice(src.indexOf("}", exportAt) + 1);
  return src.replace(/<\/script/gi, "<\\/script");
}

let cached: string | null = null;
export function dealsWidgetHtml() {
  if (cached) return cached;
  cached = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<style>
  :root{color-scheme:light dark;--bg:transparent;--card:#fff;--ink:#1d1b18;--muted:#6b665e;--line:#e4e0d8;--accent:#1f6f5c;--chip:#eef5f2;--warn:#8a5a00;--warnbg:#fff6e0}
  @media (prefers-color-scheme:dark){:root{--card:#1f1e1b;--ink:#f1eee8;--muted:#a39d92;--line:#36332d;--accent:#6fcfb2;--chip:#203a33;--warn:#f0c46a;--warnbg:#3a2f14}}
  html,body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
  .wrap{padding:4px 2px}
  .banner{background:var(--warnbg);color:var(--warn);border-radius:10px;padding:8px 12px;margin:0 0 10px;font-size:13px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
  .card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px}
  .brand{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
  .name{font-weight:600}
  .good{font-size:12px;color:var(--muted)}
  .price{display:flex;align-items:baseline;gap:8px}
  .now{font-size:18px;font-weight:700}
  .was{color:var(--muted);text-decoration:line-through}
  .chip{background:var(--chip);color:var(--accent);border-radius:8px;padding:4px 8px;font-size:12px}
  .gap{font-size:12px;color:var(--warn)}
  .meta{font-size:12px;color:var(--muted)}
  button{margin-top:auto;border:0;border-radius:9px;background:var(--accent);color:#fff;font-weight:600;padding:9px;cursor:pointer}
  .note{font-size:12px;color:var(--muted);margin-top:10px}
  .why{font-size:12px;color:var(--accent);font-weight:600}
</style></head><body><div class="wrap" id="root"><div class="meta">Loading deals…</div></div>
<script type="module">
${inlineBundle()}
const { App } = globalThis.McpExtApps;
const root = document.getElementById("root");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const app = new App({ name: "Unloq deals", version: "0.1.0" }, {}, { autoResize: true });

function render(data) {
  if (!data || !Array.isArray(data.products)) { root.innerHTML = '<div class="meta">No deals to show.</div>'; return; }
  const sales = (data.upcoming_sales || []).map((s) =>
    '<div class="banner">' + esc(s.brand) + ': ' + esc(s.what) + ' starts in ' + esc(s.starts_in_days) + ' days (' + esc(s.starts_on) + '). Waiting may be cheaper.</div>').join("");
  const recent = (data.recently_bought_in_these_categories || []).map((r) =>
    esc(r.product) + ' from ' + esc(r.brand) + ', ' + esc(r.boughtDaysAgo) + ' days ago').join("; ");
  const cards = data.products.map((p, i) =>
    '<div class="card">' +
      '<div class="brand">' + esc(p.brand) + '</div>' +
      '<div class="name">' + esc(p.product) + '</div>' +
      '<div class="good">' + esc(p.good_for) + '</div>' +
      ((p.why_for_you && p.why_for_you.length) ? '<div class="why">' + esc(p.why_for_you[0].charAt(0).toUpperCase() + p.why_for_you[0].slice(1)) + '</div>' : '') +
      '<div class="price">' + (p.price_with_your_voucher
        ? '<span class="now">' + esc(p.price_with_your_voucher) + '</span><span class="was">' + esc(p.price) + '</span>'
        : '<span class="now">' + esc(p.price) + '</span>') + '</div>' +
      (p.your_voucher_used ? '<div class="chip">Your voucher: ' + esc(p.your_voucher_used) + '</div>' : '') +
      (p.voucher_min_order_gap ? '<div class="gap">' + esc(p.voucher_min_order_gap) + '</div>' : '') +
      (p.also_unlocks ? '<div class="chip">Also unlocks ' + esc(p.also_unlocks) + '</div>' : '') +
      '<div class="meta">' + (p.arrives_in_days === 0 ? 'Arrives today' : 'Arrives in ' + esc(p.arrives_in_days) + (p.arrives_in_days === 1 ? ' day' : ' days')) + (p.arrives_in_time === false ? ', too late' : '') + '</div>' +
      (p.link ? '<button data-i="' + i + '">View at ' + esc(p.brand) + '</button>' : '') +
    '</div>').join("");
  root.innerHTML = sales + '<div class="grid">' + cards + '</div>' + (recent ? '<div class="note">Recently bought: ' + recent + '</div>' : '');
  root.querySelectorAll("button[data-i]").forEach((b) => b.addEventListener("click", () => {
    const p = data.products[Number(b.dataset.i)];
    app.openLink({ url: p.link }).catch(() => {});
  }));
}

app.ontoolresult = (params) => {
  let data = params.structuredContent;
  if (!data && params.content && params.content[0] && params.content[0].text) { try { data = JSON.parse(params.content[0].text); } catch {} }
  const links = (params._meta && params._meta["unloq/links"]) || [];
  if (data && Array.isArray(data.products)) data.products.forEach((p, i) => { p.link = links[i]; });
  render(data);
};
await app.connect();
</script></body></html>`;
  return cached;
}
