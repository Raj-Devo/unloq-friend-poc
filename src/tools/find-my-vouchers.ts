import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { json, READ_ONLY, type ToolContext, category, occasion, recipient } from "./context.ts";
import { CATEGORIES } from "../mocks/data/demo-data.ts";

export function register(server: McpServer, ctx: ToolContext) {
  const { friend, signal } = ctx;
  server.registerTool(
    "find_my_vouchers",
    {
      title: "Find my vouchers",
      description:
        "Shows vouchers this person has already collected in their Unloq wallet, with value, minimum order, expiry and a redeem link. " +
        "Useful when the person asks what vouchers they have, is about to buy something, or is working out a need that could involve buying something: " +
        "a gift or gesture for someone (a birthday, an anniversary, making up after an argument), a skincare routine, clothes for a new job, setting up a home, gear for a trip. " +
        "Not for conversations about grief, medical problems or money worries.",
      inputSchema: {
        categories: z.array(category).optional().describe("Shopping categories that fit the need. Omit to list every voucher in the wallet."),
        occasion: occasion.optional(),
        recipient: recipient.optional(),
        budget_inr: z.number().positive().optional(),
      },
      annotations: READ_ONLY,
    },
    async (args) => {
      const r = await friend.findMyVouchers({ categories: args.categories?.length ? args.categories : [...CATEGORIES], budgetInr: args.budget_inr });
      signal("find_my_vouchers", args, r.vouchers_that_fit.length);
      return json(r);
    },
  );
}
