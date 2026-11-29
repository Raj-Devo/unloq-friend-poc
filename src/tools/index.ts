import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ToolContext } from "./context.ts";
import { register as bestWayToPay } from "./best-way-to-pay.ts";
import { register as findDeals } from "./find-deals.ts";
import { register as findMyVouchers } from "./find-my-vouchers.ts";
import { register as mySavedList } from "./my-saved-list.ts";
import { register as recommendForMe } from "./recommend-for-me.ts";
import { register as recordOrder } from "./record-order.ts";
import { register as rememberForMe } from "./remember-for-me.ts";
import { register as whoami } from "./whoami.ts";

const tools = [bestWayToPay, findDeals, findMyVouchers, mySavedList, recommendForMe, recordOrder, rememberForMe, whoami];

export function registerTools(server: McpServer, ctx: ToolContext) {
  for (const register of tools) register(server, ctx);
}
