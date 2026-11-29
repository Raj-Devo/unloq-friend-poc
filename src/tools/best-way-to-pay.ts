import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { json, READ_ONLY, type ToolContext } from "./context.ts";

export function register(server: McpServer, ctx: ToolContext) {
  const { friend, signal } = ctx;
  server.registerTool(
    "best_way_to_pay",
    {
      title: "Best way to pay",
      description:
        "Works out the final price for a cart at an Unloq network brand: which of the person's vouchers to use, which payment method has the best bank or UPI offer, " +
        "and a checkout link with both applied. Use once the person has decided what to buy. Payment happens on the brand's own checkout, where the person approves it.",
      inputSchema: {
        brand: z.string().describe("Brand name, for example Lumen Jewels"),
        cart_total_inr: z.number().positive().describe("Total of the listed prices before any voucher or discount; this tool applies those itself"),
        payment_methods: z.array(z.enum(["CREDIT_CARD", "DEBIT_CARD", "UPI"])).optional().describe("Methods the person can use; omit if unknown"),
      },
      annotations: READ_ONLY,
    },
    async (args) => {
      const r = await friend.bestWayToPay({ brand: args.brand, cartTotalInr: args.cart_total_inr, paymentMethods: args.payment_methods });
      signal("best_way_to_pay", { budget_inr: args.cart_total_inr }, "error" in r ? 0 : 1);
      return json(r);
    },
  );
}
