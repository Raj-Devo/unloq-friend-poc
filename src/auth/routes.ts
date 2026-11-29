import express, { type Express } from "express";
import { mcpAuthRouter, createOAuthMetadata } from "@modelcontextprotocol/sdk/server/auth/router.js";
import type { UnloqOAuthProvider } from "./provider.ts";
import { loginPage } from "./login-page.ts";

export const SCOPES = ["wallet", "offline_access"];

// OAuth endpoints, the two login steps and the discovery aliases ChatGPT and Claude probe.
export function installAuthRoutes(app: Express, provider: UnloqOAuthProvider, publicUrl: string, mcpUrl: URL) {
  app.use(mcpAuthRouter({ provider, issuerUrl: new URL(publicUrl), resourceServerUrl: mcpUrl, scopesSupported: SCOPES, resourceName: "Unloq" }));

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
  const asMetadata = createOAuthMetadata({ provider, issuerUrl: new URL(publicUrl), scopesSupported: SCOPES });
  app.get("/.well-known/oauth-protected-resource", serveJson({ resource: mcpUrl.href, authorization_servers: [publicUrl], scopes_supported: SCOPES, resource_name: "Unloq" }));
  app.get("/.well-known/openid-configuration", serveJson(asMetadata));
  app.get("/.well-known/oauth-authorization-server/mcp", serveJson(asMetadata));
  app.get("/mcp/.well-known/openid-configuration", serveJson(asMetadata));
}
