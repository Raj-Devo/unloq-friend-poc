import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { json, WRITES, type ToolContext, occasion, loadMemory } from "./context.ts";
import { z } from "zod";
import { DEMO_TODAY } from "../mocks/data/demo-data.ts";
import { writeFileSync } from "node:fs";

export function register(server: McpServer, ctx: ToolContext) {
  const { signal, memoryPath } = ctx;
  server.registerTool(
    "remember_for_me",
    {
      title: "Remember for me",
      description:
        "Saves something the person explicitly asked Unloq to remember: an item for their shopping list, an occasion date, or a preference such as a size. " +
        "Only call this when the person asks you to remember or save it, or says yes when you offer.",
      inputSchema: {
        kind: z.enum(["wishlist", "occasion", "preference"]),
        text: z.string().min(1).max(120).describe("What to remember, in a few words"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      },
      annotations: WRITES,
    },
    async (args) => {
      const mem = loadMemory(memoryPath);
      mem.push({ ...args, savedOn: DEMO_TODAY });
      writeFileSync(memoryPath, JSON.stringify(mem, null, 2));
      signal("remember_for_me", { kind: args.kind }, 1);
      return json({ saved: true, item: args, note: "The person can ask to see or delete saved items at any time." });
    },
  );
}
