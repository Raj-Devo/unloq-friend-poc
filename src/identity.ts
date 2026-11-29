// Who the signed-in person is, as the connector knows them. The phone comes from the verified
// OTP login and is stored against the access token; the actor id is the stand-in for Unloq's
// serving_meta actor (keyed by hashed phone). Every backend call carries a short-lived token
// signed by the connector, never the assistant's own token.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type Identity = { phone: string; actorId: string };

const SECRET = process.env.UNLOQ_BACKEND_SIGNING_KEY ?? randomBytes(32).toString("hex");
const BACKEND_TOKEN_TTL_S = 60;
const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
const sign = (data: string) => createHmac("sha256", SECRET).update(data).digest();

export const actorIdFor = (phone: string) => "sm_" + createHash("sha256").update(phone).digest("hex").slice(0, 16);
export const identityFor = (phone: string): Identity => ({ phone, actorId: actorIdFor(phone) });
export const maskPhone = (phone: string) => `${phone.slice(0, 2)}******${phone.slice(-2)}`;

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
