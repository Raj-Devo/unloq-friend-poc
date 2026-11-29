import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { json, READ_ONLY, type ToolContext, category, occasion, recipient } from "./context.ts";
import { DEALS_WIDGET_URI } from "../ui/deals-widget.ts";

export function register(server: McpServer, ctx: ToolContext) {
  const { friend, signal } = ctx;
  server.registerTool(
    "find_deals",
    {
      title: "Find deals",
      description:
        "Finds products and live offers from brands in the Unloq network for a shopping category. For each product it gives the price after any voucher the person already holds, " +
        "whether it arrives in time, any reward it unlocks at another brand after buying, sales starting soon, and what the person recently bought in that category. " +
        "Useful when helping the person decide what to buy or whether to buy now. Covers only Unloq network brands.",
      inputSchema: {
        categories: z.array(category).min(1),
        occasion: occasion.optional(),
        recipient: recipient.optional(),
        budget_inr: z.number().positive().optional(),
        needed_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Date the item is needed by, YYYY-MM-DD"),
      },
      annotations: READ_ONLY,
      _meta: { ui: { resourceUri: DEALS_WIDGET_URI }, "ui/resourceUri": DEALS_WIDGET_URI, "openai/outputTemplate": DEALS_WIDGET_URI },
    },
    async (args) => {
      const r = await friend.findDeals({ categories: args.categories, budgetInr: args.budget_inr, neededBy: args.needed_by });
      signal("find_deals", args, r.products.length);
      // Cards and their links go to the card view only (result _meta is not part of the model's context).
      const cards = r.products.map((p: any) => p._card);
      const forModel = { ...r, products: r.products.map(({ _card, ...p }: any) => p) };
      return { ...json(forModel), structuredContent: forModel, _meta: { "unloq/cards": cards } };
    },
  );
}
