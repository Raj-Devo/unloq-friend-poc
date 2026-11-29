import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { DEALS_WIDGET_URI, dealsWidgetHtml } from "../ui/deals-widget.ts";

export function registerResources(server: McpServer) {
  server.registerResource(
    "deals-cards",
    DEALS_WIDGET_URI,
    { title: "Unloq deals", description: "Product cards for find_deals results", mimeType: "text/html;profile=mcp-app" },
    async () => ({ contents: [{ uri: DEALS_WIDGET_URI, mimeType: "text/html;profile=mcp-app", text: dealsWidgetHtml() }] }),
  );
}
