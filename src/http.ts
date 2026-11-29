// Streamable HTTP endpoint at /mcp, the transport ChatGPT and Claude use for remote connectors.
//
// With PUBLIC_URL set (the https address the assistants reach, e.g. a tunnel), the endpoint
// requires OAuth sign-in and each person sees only their own wallet. Without it, the endpoint
// runs open on localhost with demo person A, as before.
//
//   PUBLIC_URL=https://<tunnel-host> PORT=8787 node src/http.ts
import express from "express";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { createServer } from "./server.ts";
import { UnloqOAuthProvider, loginPage } from "./auth.ts";

const port = Number(process.env.PORT ?? 8787);
const publicUrl = process.env.PUBLIC_URL?.replace(/\/$/, "");
const runtimeDir = process.env.UNLOQ_POC_DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "runtime");
mkdirSync(runtimeDir, { recursive: true });

const app = express();
app.set("trust proxy", 1);
app.get("/", (_req, res) => res.type("text").send("unloq friend POC: MCP endpoint is /mcp\n"));

function logRequest(body: any, phone?: string) {
  const msgs = Array.isArray(body) ? body : [body];
  for (const m of msgs) {
    if (!m?.method) continue;
    const who = phone ? `…${phone.slice(-4)}` : "anon";
    const detail = m.method === "tools/call" ? ` ${m.params?.name} ${JSON.stringify(m.params?.arguments ?? {})}` : "";
    console.log(`[mcp] ${new Date().toLocaleTimeString()} ${who} ${m.method}${detail}`);
  }
}

async function handleMcp(req: express.Request, res: express.Response, phone?: string) {
  logRequest(req.body, phone);
  const server = createServer(phone);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}

if (publicUrl) {
  const mcpUrl = new URL(`${publicUrl}/mcp`);
  const provider = new UnloqOAuthProvider(join(runtimeDir, "auth.json"));
  app.use(mcpAuthRouter({
    provider,
    issuerUrl: new URL(publicUrl),
    resourceServerUrl: mcpUrl,
    scopesSupported: ["wallet", "offline_access"],
    resourceName: "Unloq",
  }));
  app.post("/login", express.urlencoded({ extended: false }), (req, res) => {
    const result = provider.completeLogin(String(req.body.request_id ?? ""), String(req.body.phone ?? ""), String(req.body.otp ?? ""));
    if ("redirect" in result) return res.redirect(302, result.redirect);
    res.status(400).type("html").send(loginPage({ requestId: String(req.body.request_id ?? ""), appName: result.appName || "your AI assistant", error: result.error, phone: String(req.body.phone ?? "") }));
  });
  const bearer = requireBearerAuth({ verifier: provider, resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(mcpUrl) });
  app.post("/mcp", bearer, express.json(), (req, res) => handleMcp(req, res, req.auth?.extra?.phone as string | undefined));
} else {
  app.post("/mcp", express.json(), (req, res) => handleMcp(req, res));
}
app.all("/mcp", (_req, res) => res.status(405).set("Allow", "POST").end());

app.listen(port, () => {
  console.log(`unloq friend POC listening on http://localhost:${port}/mcp`);
  console.log(publicUrl ? `OAuth on. Public MCP URL: ${publicUrl}/mcp` : "OAuth off (no PUBLIC_URL). Everyone is demo person A.");
});
