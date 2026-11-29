import type { Request, Response } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.ts";

function logRequest(body: any, phone?: string) {
  const msgs = Array.isArray(body) ? body : [body];
  for (const m of msgs) {
    if (!m?.method) continue;
    const who = phone ? `…${phone.slice(-4)}` : "anon";
    const detail = m.method === "tools/call" ? ` ${m.params?.name} ${JSON.stringify(m.params?.arguments ?? {})}` : "";
    console.log(`[mcp] ${new Date().toLocaleTimeString()} ${who} ${m.method}${detail}`);
  }
}

// Stateless: a fresh server per request, scoped to the person the token belongs to.
export async function handleMcp(req: Request, res: Response, phone?: string, assistant?: string) {
  logRequest(req.body, phone);
  const server = createServer(phone, assistant);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
