import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { json, READ_ONLY, type ToolContext, loadMemory } from "./context.ts";

export function register(server: McpServer, ctx: ToolContext) {
  const { memoryPath } = ctx;
  server.registerTool(
    "my_saved_list",
    {
      title: "My saved list",
      description: "Shows what the person has asked Unloq to remember: their shopping list, occasions and preferences.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () => json({ saved: loadMemory(memoryPath) }),
  );
}
