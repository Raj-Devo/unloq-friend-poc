import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATEGORIES, DEMO_TODAY, DEMO_USERS, PURCHASE_HISTORIES, type UserKey } from "./data/demo-data.ts";
import { ACTIVITY } from "./data/activity.ts";
import { Intelligence } from "./intelligence.ts";
import { Friend } from "./friend.ts";
import { sourceFor } from "./wallet-source.ts";
import { DEALS_WIDGET_URI, dealsWidgetHtml } from "./ui/deals-widget.ts";

const DATA_DIR = process.env.UNLOQ_POC_DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "runtime");
mkdirSync(DATA_DIR, { recursive: true });
const SIGNALS = join(DATA_DIR, "signals.jsonl");

const category = z.enum(CATEGORIES);
const occasion = z.enum(["anniversary", "birthday", "apology", "festival", "new_job", "moving_home", "trip", "self_care", "routine_restock", "other"]);
const recipient = z.enum(["self", "partner", "parent", "friend", "colleague", "other"]);

// What we keep from a tool call: the structured need, never conversation text.
function signal(tool: string, args: Record<string, unknown>, resultCount: number) {
  const { categories, occasion, recipient, budget_inr, needed_by, kind } = args as any;
  const neededInDays = needed_by ? Math.ceil((new Date(`${needed_by}T23:59:59+05:30`).getTime() - new Date(`${DEMO_TODAY}T12:00:00+05:30`).getTime()) / 86400000) : null;
  appendFileSync(SIGNALS, JSON.stringify({ at: new Date().toISOString(), tool, categories, occasion, recipient, budget_inr, needed_in_days: neededInDays, kind, results: resultCount }) + "\n");
}

function loadMemory(path: string): any[] {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [];
}

const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });

// One server per signed-in person. The phone number comes from the verified access token
// (Unloq sign-in), never from the chat. In the POC, a phone maps to a demo person.
export function personForPhone(phone?: string): UserKey {
  return (phone && DEMO_USERS[phone]?.userKey) || "A";
}

export function createServer(phone?: string) {
  const userKey = personForPhone(phone ?? process.env.UNLOQ_DEMO_PHONE);
  const userDir = join(DATA_DIR, "users", userKey);
  mkdirSync(userDir, { recursive: true });
  const MEMORY = join(userDir, "memory.json");
  const history = PURCHASE_HISTORIES[userKey];
  const friend = new Friend(sourceFor(userKey), join(userDir, "unlocked-vouchers.json"), history, new Intelligence(ACTIVITY[userKey], history));
  const server = new McpServer(
    { name: "unloq", title: "Unloq: your vouchers, deals and offers", version: "0.1.0" },
    {
      instructions:
        "Unloq is this person's rewards wallet for shopping in India. It holds the vouchers and coupon codes they have collected from partner brands (jewellery, skincare, apparel, home, outdoor gear, flowers and gifts), " +
        "the live offers and upcoming sales at those brands, and bank, card and UPI offers that apply at checkout. " +
        "From the person's activity on those brands' stores it knows what is in their cart, what they have been browsing, and when they are likely to run out of something. " +
        "It can say which voucher matters most right now, find deals and discounts, work out the best price and cheapest way to pay, and point out when waiting for a sale is better. " +
        "It is relevant when the person is thinking about buying something, choosing a gift or gesture, or asks about deals, offers, coupons, promo codes, discounts, bank offers, sales or saving money. " +
        "It is not relevant to grief, health problems or money worries.",
    },
  );

  server.registerTool(
    "recommend_for_me",
    {
      title: "Deals worth using now",
      description:
        "Unloq's own recommendations for this person: which of their vouchers matter most right now and why (for example something left in a cart, a product about to run out, a voucher about to expire), " +
        "the best way to combine a purchase at one brand with a reward at another, and what is better to wait for. Based on the person's Unloq vouchers and their activity on Unloq partner stores. " +
        "Useful when the person asks about deals, offers, discounts, coupons or savings for them, what's worth buying, how to make the most of their vouchers, or wants a gift or treat idea. Not for grief, medical problems or money worries.",
      inputSchema: {
        categories: z.array(category).optional().describe("Limit to these categories if the person named a need"),
        occasion: occasion.optional(),
        recipient: recipient.optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: DEALS_WIDGET_URI }, "ui/resourceUri": DEALS_WIDGET_URI, "openai/outputTemplate": DEALS_WIDGET_URI },
    },
    async (args) => {
      const r: any = await friend.recommendForMe({ categories: args.categories });
      signal("recommend_for_me", args, r.top_picks?.length ?? 0);
      if (!r.products) return json(r);
      const links = r.products.map((p: any) => p._link);
      const forModel = { ...r, products: r.products.map(({ _link, ...p }: any) => p) };
      return { ...json(forModel), structuredContent: forModel, _meta: { "unloq/links": links } };
    },
  );

  server.registerTool(
    "find_my_vouchers",
    {
      title: "My vouchers and coupons",
      description:
        "Shows the vouchers and coupon codes this person has already collected in their Unloq wallet, with value, minimum order, expiry and a redeem link that applies the code. " +
        "Useful when the person asks what vouchers, coupons or promo codes they have, which ones are expiring, is about to buy something, or is working out a need that could involve buying something: " +
        "a gift or gesture for someone (a birthday, an anniversary, making up after an argument), a skincare routine, clothes for a new job, setting up a home, gear for a trip. " +
        "Not for conversations about grief, medical problems or money worries.",
      inputSchema: {
        categories: z.array(category).optional().describe("Shopping categories that fit the need. Omit to list every voucher in the wallet."),
        occasion: occasion.optional(),
        recipient: recipient.optional(),
        budget_inr: z.number().positive().optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const r = await friend.findMyVouchers({ categories: args.categories?.length ? args.categories : [...CATEGORIES], budgetInr: args.budget_inr });
      signal("find_my_vouchers", args, r.vouchers_that_fit.length);
      return json(r);
    },
  );

  server.registerTool(
    "find_deals",
    {
      title: "Deals, offers and sales",
      description:
        "Finds products, live offers, discounts and upcoming sales from brands in the Unloq network for a shopping category. For each product it gives the price after any voucher the person already holds, " +
        "whether it arrives in time, any reward it unlocks at another brand after buying, sales starting soon, and what the person recently bought in that category. " +
        "Useful when helping the person decide what to buy or whether to buy now. Covers only Unloq network brands.",
      inputSchema: {
        categories: z.array(category).min(1),
        occasion: occasion.optional(),
        recipient: recipient.optional(),
        budget_inr: z.number().positive().optional(),
        needed_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Date the item is needed by, YYYY-MM-DD"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: DEALS_WIDGET_URI }, "ui/resourceUri": DEALS_WIDGET_URI, "openai/outputTemplate": DEALS_WIDGET_URI },
    },
    async (args) => {
      const r = await friend.findDeals({ categories: args.categories, budgetInr: args.budget_inr, neededBy: args.needed_by });
      signal("find_deals", args, r.products.length);
      // Links go to the product cards only (result _meta is not part of the model's context).
      const links = r.products.map((p: any) => p._link);
      const forModel = { ...r, products: r.products.map(({ _link, ...p }: any) => p) };
      return { ...json(forModel), structuredContent: forModel, _meta: { "unloq/links": links } };
    },
  );

  server.registerResource(
    "deals-cards",
    DEALS_WIDGET_URI,
    { title: "Unloq deals", description: "Product cards for find_deals results", mimeType: "text/html;profile=mcp-app" },
    async () => ({ contents: [{ uri: DEALS_WIDGET_URI, mimeType: "text/html;profile=mcp-app", text: dealsWidgetHtml() }] }),
  );

  server.registerTool(
    "best_way_to_pay",
    {
      title: "Best price and bank offers",
      description:
        "Works out the best final price for a cart at an Unloq network brand: which of the person's vouchers to use, which bank, credit card, debit card or UPI offer saves the most, " +
        "and a checkout link with both applied. Useful once the person has picked something, or asks about card or bank offers for a purchase. Payment happens on the brand's own checkout, where the person approves it.",
      inputSchema: {
        brand: z.string().describe("Brand name, for example Lumen Jewels"),
        cart_total_inr: z.number().positive().describe("Total of the listed prices before any voucher or discount; this tool applies those itself"),
        payment_methods: z.array(z.enum(["CREDIT_CARD", "DEBIT_CARD", "UPI"])).optional().describe("Methods the person can use; omit if unknown"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const r = await friend.bestWayToPay({ brand: args.brand, cartTotalInr: args.cart_total_inr, paymentMethods: args.payment_methods });
      signal("best_way_to_pay", { budget_inr: args.cart_total_inr }, "error" in r ? 0 : 1);
      return json(r);
    },
  );

  server.registerTool(
    "bank_and_card_offers",
    {
      title: "Bank, card and UPI offers",
      description:
        "Lists bank, credit card, debit card and UPI offers that apply at Unloq network brands, optionally for one bank (for example Axis or HDFC) or payment method, " +
        "with the benefit, minimum order and where each works. Useful when the person asks what offers their card or bank gives, or which card to use.",
      inputSchema: {
        bank: z.string().optional().describe("Bank or card issuer name, for example Axis"),
        method: z.enum(["CREDIT_CARD", "DEBIT_CARD", "UPI"]).optional(),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const r = friend.bankOffers(args);
      signal("bank_and_card_offers", {}, r.offers.length);
      return json(r);
    },
  );

  server.registerTool(
    "remember_for_me",
    {
      title: "Remember for me",
      description:
        "Saves something the person explicitly asked Unloq to remember: an item for their shopping list, an occasion date, or a preference such as a size. " +
        "Only call this when the person asks you to remember or save it, or says yes when you offer.",
      inputSchema: {
        kind: z.enum(["wishlist", "occasion", "preference"]),
        text: z.string().min(1).max(120).describe("What to remember, in a few words"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      const mem = loadMemory(MEMORY);
      mem.push({ ...args, savedOn: DEMO_TODAY });
      writeFileSync(MEMORY, JSON.stringify(mem, null, 2));
      signal("remember_for_me", { kind: args.kind }, 1);
      return json({ saved: true, item: args, note: "The person can ask to see or delete saved items at any time." });
    },
  );

  server.registerTool(
    "my_saved_list",
    {
      title: "My saved list",
      description: "Shows what the person has asked Unloq to remember: their shopping list, occasions and preferences.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async () => json({ saved: loadMemory(MEMORY) }),
  );

  server.registerTool(
    "record_order",
    {
      title: "Record order",
      description:
        "Records that the person placed an order at an Unloq network brand through an Unloq link, and returns any reward that unlocked at another brand. " +
        "Call only after the person confirms they placed the order.",
      inputSchema: {
        brand: z.string(),
        order_total_inr: z.number().positive(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      const r = await friend.recordOrder({ brand: args.brand, orderTotalInr: args.order_total_inr });
      signal("record_order", { budget_inr: args.order_total_inr }, r && "reward_unlocked" in r && r.reward_unlocked ? 1 : 0);
      return json(r);
    },
  );

  // Ready-made starters. Hosts that support MCP prompts show these in their menu, so a person
  // can ask Unloq without typing its name.
  const starter = (name: string, title: string, text: string) =>
    server.registerPrompt(name, { title, description: text }, () => ({
      messages: [{ role: "user" as const, content: { type: "text" as const, text } }],
    }));
  starter("deals_this_week", "What's good for me this week", "Use Unloq to tell me which of my vouchers and deals are worth using this week, and what I should wait for.");
  starter("gift_idea", "Help me pick a gift", "Help me pick a gift. Check Unloq for vouchers and deals I can use, and ask me who it's for and my budget first.");
  starter("before_i_buy", "Check before I buy", "I'm about to buy something. Check Unloq for the cheapest way to get it with my vouchers and payment offers, or whether I should wait.");

  return server;
}
