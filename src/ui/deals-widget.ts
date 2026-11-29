// Product cards rendered inside the chat (MCP Apps, the shared UI standard from Anthropic and
// OpenAI). The host loads this HTML in a sandboxed iframe and passes it the tool result; the
// card data and links arrive in the result's _meta["unloq/cards"], which the model never sees.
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

const STYLES = `
:root{
  color-scheme:light dark;
  --unloq-accent:#5f1ccc;--unloq-accent-ink:#ffffff;--unloq-accent-soft:#f0e9fc;--unloq-accent-text:#5f1ccc;
  --unloq-surface:#ffffff;--unloq-surface-muted:#f9fafb;--unloq-ink:#111827;--unloq-ink-muted:#6b7280;--unloq-line:#e5e7eb;
  --unloq-save:#047857;--unloq-save-soft:#ecfdf5;--unloq-warn:#92400e;--unloq-warn-soft:#fffbeb;--unloq-pill:#374151;
  --unloq-font:var(--font-sans,ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Inter,Helvetica,Arial,sans-serif);
}
:root[data-theme="dark"]{
  --unloq-accent:#7c3aed;--unloq-accent-ink:#ffffff;--unloq-accent-soft:#2a1f45;--unloq-accent-text:#c4b5fd;
  --unloq-surface:#1f1f1e;--unloq-surface-muted:#262625;--unloq-ink:#f5f5f4;--unloq-ink-muted:#a8a29e;--unloq-line:#3a3a38;
  --unloq-save:#6ee7b7;--unloq-save-soft:#13302a;--unloq-warn:#fcd34d;--unloq-warn-soft:#3a2e12;--unloq-pill:#44403c;
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --unloq-accent:#7c3aed;--unloq-accent-ink:#ffffff;--unloq-accent-soft:#2a1f45;--unloq-accent-text:#c4b5fd;
  --unloq-surface:#1f1f1e;--unloq-surface-muted:#262625;--unloq-ink:#f5f5f4;--unloq-ink-muted:#a8a29e;--unloq-line:#3a3a38;
  --unloq-save:#6ee7b7;--unloq-save-soft:#13302a;--unloq-warn:#fcd34d;--unloq-warn-soft:#3a2e12;--unloq-pill:#44403c;
}}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;color:var(--unloq-ink);font:14px/1.45 var(--unloq-font);-webkit-font-smoothing:antialiased}
.unloq-deals{padding:2px 0 4px}
.unloq-notice{display:flex;gap:10px;align-items:flex-start;background:var(--unloq-warn-soft);color:var(--unloq-warn);border-radius:12px;padding:10px 12px;margin:0 0 10px;font-size:13px}
.unloq-notice svg{flex:none;width:16px;height:16px;margin-top:2px}
.unloq-notice strong{font-weight:600}
.unloq-rail{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(264px,1fr);gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:2px 2px 6px;scrollbar-width:thin}
.unloq-rail.unloq-rail-single{grid-auto-columns:minmax(264px,380px)}
@media (max-width:440px){.unloq-rail{grid-auto-columns:84%}.unloq-rail.unloq-rail-single{grid-auto-columns:100%}}
.unloq-card{scroll-snap-align:start;display:flex;flex-direction:column;background:var(--unloq-surface);border:1px solid var(--unloq-line);border-radius:16px;overflow:hidden;min-width:0}
.unloq-card-body{display:flex;flex-direction:column;gap:10px;padding:14px 14px 12px;flex:1}
.unloq-card-top{display:flex;align-items:center;gap:10px}
.unloq-monogram{flex:none;width:36px;height:36px;border-radius:10px;display:grid;place-items:center;background:var(--unloq-accent-soft);color:var(--unloq-accent-text);font-weight:700;font-size:13px;letter-spacing:.02em}
.unloq-brand{font-weight:600;font-size:14px;line-height:1.2;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.unloq-expiry{margin-left:auto;flex:none;display:inline-flex;align-items:center;gap:4px;background:var(--unloq-pill);color:#fff;border-radius:999px;padding:3px 8px;font-size:12px;font-weight:600}
.unloq-expiry svg{width:12px;height:12px}
.unloq-expiry-soon{background:#b45309}
.unloq-reason{display:flex;gap:6px;align-items:flex-start;color:var(--unloq-accent-text);background:var(--unloq-accent-soft);border-radius:10px;padding:7px 10px;font-size:12.5px;font-weight:600;line-height:1.35}
.unloq-reason svg{flex:none;width:14px;height:14px;margin-top:1px}
.unloq-product{font-size:15px;font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.unloq-good-for{margin-top:2px;font-size:12.5px;color:var(--unloq-ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.unloq-price{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px}
.unloq-price-now{font-size:24px;font-weight:700;letter-spacing:-.01em;line-height:1.1}
.unloq-price-was{color:var(--unloq-ink-muted);text-decoration:line-through;font-size:14px}
.unloq-save{color:var(--unloq-save);background:var(--unloq-save-soft);border-radius:6px;padding:2px 6px;font-size:12px;font-weight:600}
.unloq-ticket{position:relative;display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px dashed var(--unloq-accent-text);border-radius:10px;padding:8px 12px;background:var(--unloq-accent-soft);font-size:12.5px}
.unloq-ticket::before,.unloq-ticket::after{content:"";position:absolute;top:50%;width:10px;height:10px;margin-top:-5px;border-radius:50%;background:var(--unloq-surface);border:1px dashed var(--unloq-accent-text)}
.unloq-ticket::before{left:-6px;clip-path:inset(0 0 0 50%)}
.unloq-ticket::after{right:-6px;clip-path:inset(0 50% 0 0)}
.unloq-ticket-value{font-weight:700;color:var(--unloq-accent-text)}
.unloq-ticket-ends{color:var(--unloq-ink-muted);white-space:nowrap}
.unloq-gap{display:flex;flex-direction:column;gap:6px;font-size:12.5px;color:var(--unloq-ink-muted)}
.unloq-gap strong{color:var(--unloq-ink);font-weight:600}
.unloq-bar{height:6px;border-radius:999px;background:var(--unloq-line);overflow:hidden}
.unloq-bar > span{display:block;height:100%;border-radius:999px;background:var(--unloq-accent)}
.unloq-line{display:flex;gap:6px;align-items:flex-start;font-size:12.5px;color:var(--unloq-ink-muted)}
.unloq-line svg{flex:none;width:14px;height:14px;margin-top:1px}
.unloq-line-late{color:var(--unloq-warn)}
.unloq-cta{margin:0 12px 12px;white-space:nowrap;min-height:44px;border-radius:12px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 14px;transition:filter .15s ease,transform .1s ease}
.unloq-cta svg{flex:none;width:16px;height:16px}
.unloq-cta span{overflow:hidden;text-overflow:ellipsis}
.unloq-cta-primary{background:var(--unloq-accent);color:var(--unloq-accent-ink);border:0}
.unloq-cta-secondary{background:transparent;color:var(--unloq-accent-text);border:1px solid var(--unloq-line)}
.unloq-cta:hover{filter:brightness(1.06)}
.unloq-cta:active{transform:scale(.98)}
.unloq-cta:focus-visible{outline:2px solid var(--unloq-accent-text);outline-offset:2px}
.unloq-footer{display:flex;align-items:center;gap:6px;margin-top:8px;font-size:12px;color:var(--unloq-ink-muted)}
.unloq-footer svg{width:13px;height:13px}
.unloq-empty{font-size:13px;color:var(--unloq-ink-muted);padding:4px 2px}
@media (prefers-reduced-motion:reduce){.unloq-cta{transition:none}}
`;

const SCRIPT = `
const { App, applyDocumentTheme, applyHostStyleVariables } = globalThis.McpExtApps;
const root = document.getElementById("root");
const MAX_CARDS = 3;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
const sentence = (s) => { s = String(s ?? ""); return s.charAt(0).toUpperCase() + s.slice(1); };
const friendlyDates = (s) => String(s ?? "").replace(/\\b(\\d{4}-\\d{2}-\\d{2})\\b/g, (_, d) => shortDate(d));
const initials = (name) => String(name).split(/\\s+/).filter((w) => /[A-Za-z]/.test(w[0] ?? "")).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const shortDate = (iso) => { const d = new Date(iso + "T00:00:00"); return isNaN(d) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }); };
const icon = {
  clock: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 3h6"/></svg>',
  spark: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9z"/></svg>',
  truck: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.5"/><circle cx="17" cy="17.5" r="1.5"/></svg>',
  gift: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  external: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/></svg>',
};

function notice(data) {
  const wait = (data.better_to_wait || [])[0];
  if (wait) return '<div class="unloq-notice" role="note">' + icon.calendar + '<div><strong>Worth waiting:</strong> ' + esc(wait.what) + ' at ' + esc(wait.brand) + '. ' + esc(sentence(friendlyDates(wait.why))) + '.</div></div>';
  const sale = (data.upcoming_sales || [])[0];
  if (sale) return '<div class="unloq-notice" role="note">' + icon.calendar + '<div><strong>' + esc(sale.brand) + ':</strong> ' + esc(sale.what) + ' from ' + esc(shortDate(sale.starts_on)) + ', in ' + esc(sale.starts_in_days) + ' days. Waiting may be cheaper.</div></div>';
  return "";
}

function card(c, i) {
  const soon = c.voucher && c.voucher.days_left <= 3;
  const expiry = c.voucher ? '<span class="unloq-expiry' + (soon ? ' unloq-expiry-soon' : '') + '" title="Voucher ends ' + esc(shortDate(c.voucher.expires_on)) + '">' + icon.clock + esc(c.voucher.days_left) + 'd</span>' : '';
  const reason = c.reason ? '<div class="unloq-reason">' + icon.spark + '<span>' + esc(sentence(c.reason)) + '</span></div>' : '';
  const price = c.saving_inr > 0
    ? '<div class="unloq-price"><span class="unloq-price-now">' + inr(c.final_price_inr) + '</span><span class="unloq-price-was">' + inr(c.price_inr) + '</span><span class="unloq-save">You save ' + inr(c.saving_inr) + '</span></div>'
    : '<div class="unloq-price"><span class="unloq-price-now">' + inr(c.price_inr) + '</span></div>';
  const ticket = c.voucher ? '<div class="unloq-ticket"><span><span class="unloq-ticket-value">' + esc(c.voucher.value) + '</span> with your voucher</span><span class="unloq-ticket-ends">Ends ' + esc(shortDate(c.voucher.expires_on)) + '</span></div>' : '';
  const gap = c.min_order_gap
    ? '<div class="unloq-gap"><span>Add <strong>' + inr(c.min_order_gap.needed_inr) + '</strong> more to use your ' + esc(c.min_order_gap.voucher_value) + ' voucher</span><div class="unloq-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + c.min_order_gap.min_order_inr + '" aria-valuenow="' + c.min_order_gap.cart_inr + '"><span style="width:' + Math.min(100, Math.round(100 * c.min_order_gap.cart_inr / c.min_order_gap.min_order_inr)) + '%"></span></div></div>'
    : '';
  const unlocks = c.unlocks ? '<div class="unloq-line">' + icon.gift + '<span>Also unlocks ' + esc(c.unlocks) + '</span></div>' : '';
  const late = c.arrives_in_time === false;
  const arrives = '<div class="unloq-line' + (late ? ' unloq-line-late' : '') + '">' + icon.truck + '<span>' + (c.arrives_in_days === 0 ? 'Arrives today' : 'Arrives in ' + esc(c.arrives_in_days) + (c.arrives_in_days === 1 ? ' day' : ' days')) + (late ? ', too late for your date' : '') + '</span></div>';
  const redeem = c.action === "redeem";
  const cta = c.link
    ? '<button type="button" class="unloq-cta ' + (redeem ? 'unloq-cta-primary' : 'unloq-cta-secondary') + '" data-index="' + i + '"><span>' + (redeem ? 'Redeem at ' : 'View at ') + esc(c.brand) + '</span>' + icon.external + '</button>'
    : '';
  return '<article class="unloq-card" aria-label="' + esc(c.product + ' at ' + c.brand) + '"><div class="unloq-card-body">' +
    '<div class="unloq-card-top"><div class="unloq-monogram" aria-hidden="true">' + esc(initials(c.brand)) + '</div><div class="unloq-brand">' + esc(c.brand) + '</div>' + expiry + '</div>' +
    reason + '<div><div class="unloq-product">' + esc(c.product) + '</div><div class="unloq-good-for">' + esc(sentence(c.good_for)) + '</div></div>' + price + ticket + gap + unlocks + arrives +
    '</div>' + cta + '</article>';
}

function render(data, cards) {
  const shown = (cards || []).filter(Boolean).slice(0, MAX_CARDS);
  if (!shown.length) { root.innerHTML = '<div class="unloq-empty">No matching deals from your Unloq brands right now.</div>'; return; }
  const anyVoucher = shown.some((c) => c.voucher);
  root.innerHTML = notice(data || {}) +
    '<div class="unloq-rail' + (shown.length === 1 ? ' unloq-rail-single' : '') + '">' + shown.map(card).join("") + '</div>' +
    '<div class="unloq-footer">' + icon.shield + '<span>' + (anyVoucher ? 'Prices include your Unloq voucher. It applies on the brand\\'s checkout.' : 'From brands in your Unloq network.') + '</span></div>';
  root.querySelectorAll("button[data-index]").forEach((b) => b.addEventListener("click", () => {
    const c = shown[Number(b.dataset.index)];
    if (c && c.link) app.openLink({ url: c.link }).catch(() => {});
  }));
}

const app = new App({ name: "Unloq deals", version: "0.2.0" }, {}, { autoResize: true });
const applyHost = (ctx) => {
  if (!ctx) return;
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles && ctx.styles.variables) applyHostStyleVariables(ctx.styles.variables);
};
app.onhostcontextchanged = applyHost;
app.ontoolresult = (params) => {
  let data = params.structuredContent;
  if (!data && params.content && params.content[0] && params.content[0].text) { try { data = JSON.parse(params.content[0].text); } catch {} }
  render(data, params._meta && params._meta["unloq/cards"]);
};
await app.connect();
applyHost(app.getHostContext());
`;

let cached: string | null = null;
export function dealsWidgetHtml() {
  if (cached) return cached;
  cached = `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<style>${STYLES}</style></head><body><div class="unloq-deals" id="root"><div class="unloq-empty">Loading your deals…</div></div>
<script type="module">
${inlineBundle()}
${SCRIPT}
</script></body></html>`;
  return cached;
}
