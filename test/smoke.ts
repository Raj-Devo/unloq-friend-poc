// Deterministic checks: connect as an MCP client over stdio, list tools, call each one,
// and assert the things the POC must guarantee (no codes or pins leak, maths is right,
// expired and redeemed vouchers are hidden, the unlock reward lands in the wallet).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const dataDir = mkdtempSync(join(tmpdir(), "unloq-poc-smoke-"));
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [new URL("../index.ts", import.meta.url).pathname, "--stdio"],
  env: { ...process.env, UNLOQ_POC_DATA_DIR: dataDir } as Record<string, string>,
});
const client = new Client({ name: "smoke", version: "0" });
await client.connect(transport);

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  return JSON.parse(r.content[0].text);
};
const cardsOf = async (name: string, args: Record<string, unknown> = {}) => {
  const r: any = await client.callTool({ name, arguments: args });
  return { model: r.content[0].text as string, cards: r._meta?.["unloq/cards"] as any[] };
};

let passed = 0;
const check = (label: string, fn: () => void) => { fn(); passed++; console.log(`ok  ${label}`); };

const { tools } = await client.listTools();
check("eight tools registered with annotations", () => {
  assert.deepEqual(tools.map((t) => t.name).sort(), ["best_way_to_pay", "find_deals", "find_my_vouchers", "my_saved_list", "recommend_for_me", "record_order", "remember_for_me", "whoami"]);
  for (const t of tools) assert.ok(t.annotations && typeof t.annotations.readOnlyHint === "boolean", `${t.name} annotations`);
});

const mine = await call("find_my_vouchers", { categories: ["jewellery"], occasion: "apology", recipient: "partner" });
check("Lumen Jewels voucher found for a jewellery need", () => {
  assert.equal(mine.vouchers_that_fit[0].brand, "Lumen Jewels");
  assert.equal(mine.vouchers_that_fit[0].days_left, 7);
});
check("codes and pins never leave the server", () => {
  const all = JSON.stringify(mine);
  assert.ok(!all.includes("LUMDEMO") && !all.includes("TRLDEMO") && !all.includes("\"pin\""));
});
check("redeemed NestHome voucher is hidden", () => {
  assert.ok(!JSON.stringify(mine).includes("NestHome"));
});

const everything = await call("find_my_vouchers", {});
check("'what vouchers do I have' works without a category", () => assert.equal(everything.vouchers_that_fit.length, 3));

const deals = await call("find_deals", { categories: ["jewellery"], needed_by: "2026-12-05" });
check("pendant price after voucher is ₹1,499", () => {
  const p = deals.products.find((x: any) => x.product.startsWith("Heart Halo"));
  assert.equal(p.price_with_your_voucher, "₹1,499");
  assert.equal(p.arrives_in_time, true);
});
check("intelligence: no unprompted flower unlock, person A shows no interest in Bloom & Petal", () => {
  const p = deals.products.find((x: any) => x.product.startsWith("Heart Halo"));
  assert.equal(p.also_unlocks, null);
  assert.match(p.why_for_you[0], /in your Lumen Jewels cart for 2 days/);
});
check("earrings under the minimum order show the gap", () => {
  const p = deals.products.find((x: any) => x.product.startsWith("Minimal hoop"));
  assert.match(p.voucher_min_order_gap, /₹200 more/);
});

const skin = await call("find_deals", { categories: ["skincare"] });
check("recent skincare purchases are returned so the friend can say 'not yet'", () => {
  assert.ok(skin.recently_bought_in_these_categories.some((p: any) => p.product.includes("moisturiser") && p.boughtDaysAgo === 21));
});

check("intelligence: serum unlock is shown because A keeps looking at Loomcraft shirts", () => {
  const p = skin.products.find((x: any) => x.product.startsWith("10% Niacinamide"));
  assert.match(p.also_unlocks, /Loomcraft.*Relevant because you looked at Linen shirt/);
});

const rec = await call("recommend_for_me", {});
check("intelligence: top pick is the abandoned Lumen Jewels pendant at ₹1,499, with reasons", () => {
  assert.equal(rec.top_picks[0].brand, "Lumen Jewels");
  assert.equal(rec.top_picks[0].price_with_your_voucher, "₹1,499");
  assert.ok(rec.top_picks[0].why.some((w: string) => /cart/.test(w)) && rec.top_picks[0].why.some((w: string) => /expires in 7 days/.test(w)));
});
check("intelligence: best pairing is a Dewdrop sunscreen restock that unlocks Loomcraft shirts, from Unloq data", () => {
  assert.equal(rec.best_pairing.buy_at, "Dewdrop Skin");
  assert.equal(rec.best_pairing.buy, "SPF 50 gel sunscreen");
  assert.match(rec.best_pairing.why_it_helps, /Loomcraft/);
  assert.match(rec.best_pairing.order_gap, /₹50 more/);
});
check("intelligence: says wait for shirts because the Loomcraft sale starts in 5 days", () => {
  assert.ok(rec.better_to_wait.some((w: any) => w.brand === "Loomcraft" && /in 5 days/.test(w.why)));
});
check("recommendation cards carry no links for the model", () => assert.ok(!JSON.stringify(rec).includes("_link")));

const jewelleryCards = await cardsOf("find_deals", { categories: ["jewellery"] });
const halo = jewelleryCards.cards.find((c) => c.product.startsWith("Heart Halo"));
const pearl = jewelleryCards.cards.find((c) => c.product.startsWith("Pearl Drop"));
const hoops = jewelleryCards.cards.find((c) => c.product.startsWith("Minimal hoop"));
check("cards: the button opens the backend redeem URL as returned", () => {
  assert.equal(halo.action, "redeem");
  assert.equal(halo.link, "https://lumenjewels.example/?unloq_voucher=offer_lum_1000");
});
check("cards: under a voucher's minimum the card shows the gap and links to the voucher's redeem URL", () => {
  assert.equal(hoops.action, "view");
  assert.equal(hoops.min_order_gap.needed_inr, 200);
  assert.equal(hoops.link, "https://lumenjewels.example/?unloq_voucher=offer_lum_1000");
});
check("cards: a reason is shown only when it's true of that exact product", () => {
  assert.equal(halo.reason, "In your cart for 2 days");
  assert.equal(pearl.reason, "You viewed this 2 times this week");
  assert.equal(hoops.reason, null);
});
check("cards: card data and links stay out of the model's context", () => {
  assert.doesNotMatch(jewelleryCards.model, /_card|"link"/);
});
check("cards: price, saving and voucher match the model's numbers", () => {
  assert.equal(halo.final_price_inr, 1499);
  assert.equal(halo.saving_inr, 1000);
  assert.deepEqual(halo.voucher, { value: "₹1,000 off", expires_on: "2026-12-06", days_left: 7 });
});
const shirts = await call("find_deals", { categories: ["apparel"] });
check("upcoming Loomcraft sale is returned so the friend can say 'wait'", () => {
  assert.equal(shirts.upcoming_sales[0].starts_in_days, 5);
});

const pay = await call("best_way_to_pay", { brand: "Lumen Jewels", cart_total_inr: 2499, payment_methods: ["CREDIT_CARD", "UPI"] });
check("voucher + Axis card stack to ₹1,350", () => {
  assert.equal(pay.you_pay, "₹1,350");
  assert.match(pay.checkout_link, /unloq_voucher=offer_lum_1000/);
});

const order = await call("record_order", { brand: "Dewdrop Skin", order_total_inr: 649 });
check("Dewdrop order unlocks a Loomcraft voucher", () => assert.equal(order.reward_unlocked.brand, "Loomcraft"));
const after = await call("find_my_vouchers", { categories: ["apparel"] });
check("unlocked Loomcraft voucher is now in the wallet", () => assert.equal(after.vouchers_that_fit[0].brand, "Loomcraft"));

await call("remember_for_me", { kind: "occasion", text: "Anniversary with wife", date: "2027-02-14" });
const saved = await call("my_saved_list");
check("saved occasion comes back", () => assert.equal(saved.saved[0].text, "Anniversary with wife"));

await client.close();
console.log(`\n${passed} checks passed. Signals written to ${dataDir}/signals.jsonl`);
