import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { json, WRITES, type ToolContext } from "./context.ts";

export function register(server: McpServer, ctx: ToolContext) {
  const { friend, signal } = ctx;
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
      annotations: WRITES,
    },
    async (args) => {
      const r = await friend.recordOrder({ brand: args.brand, orderTotalInr: args.order_total_inr });
      signal("record_order", { budget_inr: args.order_total_inr }, r && "reward_unlocked" in r && r.reward_unlocked ? 1 : 0);
      return json(r);
    },
  );
}
