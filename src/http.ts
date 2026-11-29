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
import { mcpAuthRouter, createOAuthMetadata, getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { createServer } from "./server.ts";
import { UnloqOAuthProvider, loginPage } from "./auth.ts";

const port = Number(process.env.PORT ?? 8787);
const publicUrl = process.env.PUBLIC_URL?.replace(/\/$/, "");
const runtimeDir = process.env.UNLOQ_POC_DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "runtime");
mkdirSync(runtimeDir, { recursive: true });

const app = express();
app.set("trust proxy", 1);
app.use((req, res, next) => {
  res.on("finish", () => console.log(`[http] ${new Date().toLocaleTimeString()} ${req.method} ${req.originalUrl.split("?")[0]} -> ${res.statusCode}${req.headers.authorization ? " [bearer]" : ""}`));
  next();
});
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
  const page = (res: express.Response, status: number, o: Parameters<typeof loginPage>[0]) => res.status(status).type("html").send(loginPage(o));
  app.post("/login/send", express.urlencoded({ extended: false }), (req, res) => {
    const requestId = String(req.body.request_id ?? "");
    const phone = String(req.body.phone ?? "");
    const r = provider.sendOtp(requestId, phone, req.ip ?? "unknown");
    if ("error" in r) return page(res, 400, { requestId, appName: r.appName || "your AI assistant", error: r.error, phone });
    page(res, 200, { requestId, appName: r.appName, phone: r.phone, step: "code" });
  });
  app.post("/login", express.urlencoded({ extended: false }), (req, res) => {
    const requestId = String(req.body.request_id ?? "");
    const result = provider.completeLogin(requestId, String(req.body.phone ?? ""), String(req.body.otp ?? ""));
    if ("redirect" in result) return res.redirect(302, result.redirect);
    page(res, 400, { requestId, appName: result.appName || "your AI assistant", error: result.error, phone: result.phone, step: result.phone ? "code" : "phone" });
  });
  const serveJson = (body: unknown) => (_req: express.Request, res: express.Response) => res.set("access-control-allow-origin", "*").json(body);
  const asMetadata = createOAuthMetadata({ provider, issuerUrl: new URL(publicUrl), scopesSupported: ["wallet", "offline_access"] });
  app.get("/.well-known/oauth-protected-resource", serveJson({ resource: mcpUrl.href, authorization_servers: [publicUrl], scopes_supported: ["wallet", "offline_access"], resource_name: "Unloq" }));
  app.get("/.well-known/openid-configuration", serveJson(asMetadata));
  app.get("/.well-known/oauth-authorization-server/mcp", serveJson(asMetadata));
  app.get("/mcp/.well-known/openid-configuration", serveJson(asMetadata));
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
