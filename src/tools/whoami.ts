import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { json, READ_ONLY, type ToolContext } from "./context.ts";
import { DEMO_USERS } from "../mocks/data/demo-data.ts";
import { maskPhone } from "../identity/identity.ts";

export function register(server: McpServer, ctx: ToolContext) {
  const { identity, signedInPhone } = ctx;
  server.registerTool(
    "whoami",
    {
      title: "Who is signed in",
      description: "Shows which Unloq account is connected (masked phone) and how long the sign-in lasts. Use when the person asks if they are signed in or which account is connected.",
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async (_args, extra) => {
      const expiresAt = extra.authInfo?.expiresAt;
      return json({
        signed_in_as: DEMO_USERS[signedInPhone]?.label ?? "Unloq user",
        phone: maskPhone(signedInPhone),
        actor_id: identity.actorId,
        scopes: extra.authInfo?.scopes,
        token_expires_in_minutes: expiresAt ? Math.max(0, Math.round((expiresAt * 1000 - Date.now()) / 60000)) : null,
      });
    },
  );
}
