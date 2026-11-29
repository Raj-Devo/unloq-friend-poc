import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { json, READ_ONLY, type ToolContext, category, occasion, recipient } from "./context.ts";
import { DEALS_WIDGET_URI } from "../ui/deals-widget.ts";

export function register(server: McpServer, ctx: ToolContext) {
  const { friend, signal } = ctx;
  server.registerTool(
    "recommend_for_me",
    {
      title: "Recommend for me",
      description:
        "Unloq's own recommendations for this person: which of their vouchers matter most right now and why (for example something left in a cart, a product about to run out, a voucher about to expire), " +
        "the best way to combine a purchase at one brand with a reward at another, and what is better to wait for. Based on the person's Unloq vouchers and their activity on Unloq partner stores. " +
        "Useful when the person asks about deals, offers, discounts, coupons or savings for them, what's worth buying, how to make the most of their vouchers, or wants a gift or treat idea. Not for grief, medical problems or money worries.",
      inputSchema: {
        categories: z.array(category).optional().describe("Limit to these categories if the person named a need"),
        occasion: occasion.optional(),
        recipient: recipient.optional(),
      },
      annotations: READ_ONLY,
      _meta: { ui: { resourceUri: DEALS_WIDGET_URI }, "ui/resourceUri": DEALS_WIDGET_URI, "openai/outputTemplate": DEALS_WIDGET_URI },
    },
    async (args) => {
      const r: any = await friend.recommendForMe({ categories: args.categories });
      signal("recommend_for_me", args, r.top_picks?.length ?? 0);
      if (!r.products) return json(r);
      const cards = r.products.map((p: any) => p._card);
      const forModel = { ...r, products: r.products.map(({ _card, ...p }: any) => p) };
      return { ...json(forModel), structuredContent: forModel, _meta: { "unloq/cards": cards } };
    },
  );
}
