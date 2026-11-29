import { z } from "zod";
import { existsSync, readFileSync } from "node:fs";
import { CATEGORIES } from "../mocks/data/demo-data.ts";
import type { Identity } from "../identity/identity.ts";
import type { Friend } from "../services/friend.ts";

export type ToolContext = {
  identity: Identity;
  signedInPhone: string;
  friend: Friend;
  memoryPath: string;
  signal: (tool: string, args: Record<string, unknown>, resultCount: number) => void;
};

export const category = z.enum(CATEGORIES);
export const occasion = z.enum(["anniversary", "birthday", "apology", "festival", "new_job", "moving_home", "trip", "self_care", "routine_restock", "other"]);
export const recipient = z.enum(["self", "partner", "parent", "friend", "colleague", "other"]);

export const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const WRITES = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

export const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });

export function loadMemory(path: string): any[] {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [];
}
