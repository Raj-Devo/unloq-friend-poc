import type { Request } from "express";
import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { getOAuthProtectedResourceMetadataUrl } from "@modelcontextprotocol/sdk/server/auth/router.js";
import type { UnloqOAuthProvider } from "../auth/provider.ts";

export const bearerAuth = (provider: UnloqOAuthProvider, mcpUrl: URL) =>
  requireBearerAuth({ verifier: provider, resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(mcpUrl) });

// The signed-in phone, taken from the verified access token and never from the request body.
export const phoneFromToken = (req: Request) => req.auth?.extra?.phone as string | undefined;
