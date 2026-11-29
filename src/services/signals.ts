import { appendFileSync } from "node:fs";
import { DEMO_TODAY } from "../mocks/data/demo-data.ts";
import { config } from "../config.ts";

// What we keep from a tool call: the structured need, never conversation text.
export function recordSignal(tool: string, args: Record<string, unknown>, resultCount: number) {
  const { categories, occasion, recipient, budget_inr, needed_by, kind } = args as any;
  const neededInDays = needed_by ? Math.ceil((new Date(`${needed_by}T23:59:59+05:30`).getTime() - new Date(`${DEMO_TODAY}T12:00:00+05:30`).getTime()) / 86400000) : null;
  appendFileSync(config.signalsPath, JSON.stringify({ at: new Date().toISOString(), tool, categories, occasion, recipient, budget_inr, needed_in_days: neededInDays, kind, results: resultCount }) + "\n");
}
