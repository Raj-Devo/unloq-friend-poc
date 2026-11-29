import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const runtimeDir = process.env.UNLOQ_POC_DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "runtime");
mkdirSync(runtimeDir, { recursive: true });

export const config = {
  port: Number(process.env.PORT ?? 8787),
  publicUrl: process.env.PUBLIC_URL?.replace(/\/$/, ""),
  runtimeDir,
  signalsPath: join(runtimeDir, "signals.jsonl"),
  authStatePath: join(runtimeDir, "auth.json"),
};
