import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { DEMO_USERS, PURCHASE_HISTORIES, type UserKey } from "../mocks/data/demo-data.ts";
import { ACTIVITY } from "../mocks/data/activity.ts";
import { Intelligence } from "../services/intelligence.ts";
import { Friend } from "../services/friend.ts";
import { sourceFor } from "../services/wallet-source.ts";
import { recordSignal } from "../services/signals.ts";
import { identityFor } from "../identity/identity.ts";
import { config } from "../config.ts";
import { registerTools } from "../tools/index.ts";
import { registerResources } from "./resources.ts";
import { registerPrompts } from "./prompts.ts";

// One server per signed-in person. The phone number comes from the verified access token
// (Unloq sign-in), never from the chat. In the POC, a phone maps to a demo person.
export function personForPhone(phone?: string): UserKey {
  return (phone && DEMO_USERS[phone]?.userKey) || "N";
}

export function createServer(phone?: string, assistant?: string) {
  const signedInPhone = phone ?? process.env.UNLOQ_DEMO_PHONE ?? "9000000001";
  const identity = identityFor(signedInPhone);
  const userKey = personForPhone(signedInPhone);
  const userDir = join(config.runtimeDir, "users", userKey === "N" ? identity.actorId : userKey);
  mkdirSync(userDir, { recursive: true });
  const memoryPath = join(userDir, "memory.json");
  const history = PURCHASE_HISTORIES[userKey];
  const friend = new Friend(sourceFor(identity), join(userDir, "unlocked-vouchers.json"), history, new Intelligence(ACTIVITY[userKey], history), assistant);
  const server = new McpServer(
    { name: "unloq", title: "Unloq", version: "0.1.0" },
    {
      instructions:
        "Unloq is this person's rewards wallet. It holds the vouchers they have collected from partner brands in India (jewellery, skincare, apparel, home, outdoor gear, flowers and gifts), " +
        "and knows from their activity on those brands' stores what they have in their cart, what they have been browsing, and when they are likely to run out of something. " +
        "It can say which voucher matters most right now, find deals, work out the cheapest way to pay, and point out when waiting for a sale is better. " +
        "It is relevant when the person is thinking about buying something, choosing a gift or gesture, or asks about deals, offers, vouchers, discounts or savings. " +
        "It is not relevant to grief, health problems or money worries.",
    },
  );

  registerTools(server, { identity, signedInPhone, friend, memoryPath, signal: recordSignal });
  registerResources(server);
  registerPrompts(server);
  return server;
}
