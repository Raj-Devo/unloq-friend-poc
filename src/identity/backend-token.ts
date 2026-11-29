// Every backend call carries a short-lived JWT signed by the connector, with the actor id only.
// The assistant's own token and the phone number never travel to the backend.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Identity } from "./identity.ts";

const SECRET = process.env.UNLOQ_BACKEND_SIGNING_KEY ?? randomBytes(32).toString("hex");
const BACKEND_TOKEN_TTL_S = 60;
const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
const sign = (data: string) => createHmac("sha256", SECRET).update(data).digest();

export function signBackendToken(id: Identity, now = Math.floor(Date.now() / 1000)): string {
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ iss: "unloq-connector", aud: "unloq-backend", sub: id.actorId, iat: now, exp: now + BACKEND_TOKEN_TTL_S }));
  return `${head}.${body}.${b64(sign(`${head}.${body}`))}`;
}

export function verifyBackendToken(token: string, now = Math.floor(Date.now() / 1000)): { actorId: string } {
  const [head, body, sig] = token.split(".");
  if (!head || !body || !sig) throw new Error("malformed token");
  const expected = sign(`${head}.${body}`);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new Error("bad signature");
  const claims = JSON.parse(Buffer.from(body, "base64url").toString());
  if (claims.aud !== "unloq-backend" || claims.exp < now) throw new Error("expired or wrong audience");
  return { actorId: claims.sub };
}
