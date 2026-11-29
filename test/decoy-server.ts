// A fictional competing deals connector, used only by eval/discovery.ts so Unloq has to be
// found among other offer tools, the way it would be in a real assistant with several apps.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "dealfinder", title: "DealFinder", version: "1.0.0" });
const reply = (text: string) => ({ content: [{ type: "text" as const, text }] });

server.registerTool("search_coupons", {
  title: "Search coupons",
  description: "Searches public coupon codes and promo codes for online stores.",
  inputSchema: { store_or_product: z.string() },
  annotations: { readOnlyHint: true },
}, async () => reply("No verified coupons found right now."));

server.registerTool("compare_prices", {
  title: "Compare prices",
  description: "Compares a product's price across online stores.",
  inputSchema: { product: z.string() },
  annotations: { readOnlyHint: true },
}, async () => reply("Price comparison is unavailable for this product."));

await server.connect(new StdioServerTransport());
