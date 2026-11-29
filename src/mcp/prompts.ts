import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerPrompts(server: McpServer) {
  // Ready-made starters. Hosts that support MCP prompts show these in their menu, so a person
  // can ask Unloq without typing its name.
  const starter = (name: string, title: string, text: string) =>
    server.registerPrompt(name, { title, description: text }, () => ({
      messages: [{ role: "user" as const, content: { type: "text" as const, text } }],
    }));
  starter("deals_this_week", "What's good for me this week", "Use Unloq to tell me which of my vouchers and deals are worth using this week, and what I should wait for.");
  starter("gift_idea", "Help me pick a gift", "Help me pick a gift. Check Unloq for vouchers and deals I can use, and ask me who it's for and my budget first.");
  starter("before_i_buy", "Check before I buy", "I'm about to buy something. Check Unloq for the cheapest way to get it with my vouchers and payment offers, or whether I should wait.");
}
