// Streamable HTTP endpoint at /mcp, the transport ChatGPT and Claude use for remote connectors.
//
// With PUBLIC_URL set (the https address the assistants reach, e.g. a tunnel), the endpoint
// requires OAuth sign-in and each person sees only their own wallet. Without it, the endpoint
// runs open on localhost with demo person A.
import express from "express";
import { config } from "./config.ts";
import { requestLogger } from "./middleware/request-logger.ts";
import { assistantFromToken, bearerAuth, phoneFromToken } from "./middleware/bearer-auth.ts";
import { UnloqOAuthProvider } from "./auth/provider.ts";
import { installAuthRoutes } from "./auth/routes.ts";
import { handleMcp } from "./mcp/handler.ts";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(requestLogger);
  app.get("/", (_req, res) => res.type("text").send("unloq friend POC: MCP endpoint is /mcp\n"));

  if (config.publicUrl) {
    const mcpUrl = new URL(`${config.publicUrl}/mcp`);
    const provider = new UnloqOAuthProvider(config.authStatePath);
    installAuthRoutes(app, provider, config.publicUrl, mcpUrl);
    app.post("/mcp", bearerAuth(provider, mcpUrl), express.json(), (req, res) => handleMcp(req, res, phoneFromToken(req), assistantFromToken(req)));
  } else {
    app.post("/mcp", express.json(), (req, res) => handleMcp(req, res));
  }
  app.all("/mcp", (_req, res) => res.status(405).set("Allow", "POST").end());
  return app;
}
