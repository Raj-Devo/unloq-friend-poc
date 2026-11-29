// Entry point. `node index.ts` starts the HTTP connector; `node index.ts --stdio` runs it over stdio.
import { config } from "./src/config.ts";

if (process.argv.includes("--stdio")) {
  const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
  const { createServer } = await import("./src/mcp/server.ts");
  await createServer().connect(new StdioServerTransport());
} else {
  const { createApp } = await import("./src/app.ts");
  createApp().listen(config.port, () => {
    console.log(`unloq friend POC listening on http://localhost:${config.port}/mcp`);
    console.log(config.publicUrl ? `OAuth on. Public MCP URL: ${config.publicUrl}/mcp` : "OAuth off (no PUBLIC_URL). Everyone is demo person A.");
  });
}
