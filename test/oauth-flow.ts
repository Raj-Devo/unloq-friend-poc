// Walks the exact OAuth flow Claude and ChatGPT run against a connector, then checks that each
// signed-in person sees only their own wallet. Runs the HTTP server on localhost:8788.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const BASE = "http://localhost:8788";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const server = spawn(process.execPath, [new URL("../index.ts", import.meta.url).pathname], {
  env: { ...process.env, PORT: "8788", PUBLIC_URL: BASE, UNLOQ_OTP_RESEND_MS: "1500", UNLOQ_IP_SEND_LIMIT: "14", UNLOQ_POC_DATA_DIR: mkdtempSync(join(tmpdir(), "unloq-oauth-")) },
  stdio: ["ignore", "pipe", "inherit"],
});
let serverOut = "";
await new Promise<void>((ok) => server.stdout!.on("data", (d) => { serverOut += String(d); if (String(d).includes("listening")) ok(); }));
const lastSms = async () => { await new Promise((r) => setTimeout(r, 100)); return [...serverOut.matchAll(/your Unloq code is (\d{6})/g)].pop()?.[1]!; };
const form = (o: Record<string, string>) => ({ method: "POST", redirect: "manual" as const, headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o) });

let passed = 0;
const check = async (label: string, fn: () => unknown) => { await fn(); passed++; console.log(`ok  ${label}`); };
const b64url = (b: Buffer) => b.toString("base64url");

async function mcp(token: string | null, method: string, params: unknown, id = 1) {
  const res = await fetch(`${BASE}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  const text = await res.text();
  const data = text.split("\n").find((l) => l.startsWith("data: "));
  return { res, body: data ? JSON.parse(data.slice(6)) : text };
}
async function tool(token: string, name: string, args: Record<string, unknown> = {}) {
  const { body } = await mcp(token, "tools/call", { name, arguments: args });
  return JSON.parse(body.result.content[0].text);
}

try {
  const unauth = await mcp(null, "tools/list", {});
  await check("no token: 401 with resource_metadata in WWW-Authenticate", () => {
    assert.equal(unauth.res.status, 401);
    assert.match(unauth.res.headers.get("www-authenticate") ?? "", /resource_metadata="http:\/\/localhost:8788\/\.well-known\/oauth-protected-resource\/mcp"/);
  });

  const prm = await (await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`)).json();
  await check("protected resource metadata: resource equals the MCP URL exactly", () => {
    assert.equal(prm.resource, `${BASE}/mcp`);
    assert.ok(prm.authorization_servers?.length);
  });

  const asMeta = await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json();
  await check("authorization server metadata: registration endpoint and PKCE S256", () => {
    assert.ok(asMeta.registration_endpoint && asMeta.authorization_endpoint && asMeta.token_endpoint);
    assert.ok(asMeta.code_challenge_methods_supported.includes("S256"));
  });

  const reg = await (await fetch(asMeta.registration_endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }),
  })).json();
  await check("dynamic client registration returns a client_id", () => assert.ok(reg.client_id));

  async function begin(phone: string) {
    const verifier = b64url(randomBytes(32));
    const challenge = b64url(createHash("sha256").update(verifier).digest());
    const auth = new URL(asMeta.authorization_endpoint);
    Object.entries({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "s123", scope: "wallet offline_access", resource: `${BASE}/mcp` })
      .forEach(([k, v]) => auth.searchParams.set(k, v));
    const page = await (await fetch(auth, { redirect: "manual" })).text();
    const requestId = page.match(/name="request_id" value="([^"]+)"/)?.[1];
    assert.ok(requestId, "login page has a request id");
    const send = await fetch(`${BASE}/login/send`, form({ request_id: requestId!, phone }));
    return { requestId: requestId!, verifier, send, sendHtml: await send.text() };
  }
  const verify = (c: { requestId: string }, phone: string, otp: string) => fetch(`${BASE}/login`, form({ request_id: c.requestId, phone, otp }));
  async function signIn(phone: string) {
    const c = await begin(phone);
    return { login: await verify(c, phone, await lastSms()), verifier: c.verifier };
  }
  async function token(params: Record<string, string>) {
    return fetch(asMeta.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: reg.client_id, ...params }) });
  }

  const short = await begin("12345");
  await check("a number that is not 10 digits gets no code", () => { assert.equal(short.send.status, 400); assert.match(short.sendHtml, /10-digit/); });

  const w = await begin("9000000001");
  await check("code page masks the phone and the code is a random 6 digits printed in the terminal", async () => {
    assert.match(w.sendHtml, /90\*{6}01/);
    assert.match(await lastSms(), /^\d{6}$/);
  });
  const again = await fetch(`${BASE}/login/send`, form({ request_id: w.requestId, phone: "9000000001" }));
  await check("asking for another code straight away is blocked", async () => assert.match(await again.text(), /Wait a minute/));
  const wrong = await verify(w, "9000000001", "000000");
  await check("wrong OTP is rejected on the login page", () => assert.equal(wrong.status, 400));
  const right = await verify(w, "9000000001", await lastSms());
  await check("right OTP after a wrong try still works", () => assert.equal(right.status, 302));

  const lock = await begin("9000000002");
  let lastLock = 400, lockHtml = "";
  for (let i = 0; i < 5; i++) { const r = await verify(lock, "9000000002", "000000"); lastLock = r.status; lockHtml = await r.text(); }
  await check("5 wrong codes burn the code", () => assert.match(lockHtml, /Too many wrong codes/));
  const afterLock = await verify(lock, "9000000002", await lastSms());
  await check("the burned code no longer works", () => assert.equal(afterLock.status, 400));

  const a = await signIn("9000000001");
  const redirectA = new URL(a.login.headers.get("location")!);
  await check("correct OTP redirects to the assistant's callback with code and state", () => {
    assert.equal(a.login.status, 302);
    assert.equal(`${redirectA.origin}${redirectA.pathname}`, REDIRECT);
    assert.equal(redirectA.searchParams.get("state"), "s123");
  });
  const badPkce = await token({ grant_type: "authorization_code", code: redirectA.searchParams.get("code")!, code_verifier: "not-the-verifier", redirect_uri: REDIRECT });
  await check("token exchange fails with the wrong PKCE verifier", () => assert.equal(badPkce.status, 400));

  const a2 = await signIn("9000000001");
  const codeA = new URL(a2.login.headers.get("location")!).searchParams.get("code")!;
  const tokA = await (await token({ grant_type: "authorization_code", code: codeA, code_verifier: a2.verifier, redirect_uri: REDIRECT, resource: `${BASE}/mcp` })).json();
  await check("token exchange returns access and refresh tokens", () => assert.ok(tokA.access_token && tokA.refresh_token));

  await new Promise((r) => setTimeout(r, 1600));
  const b = await signIn("9000000002");
  const codeB = new URL(b.login.headers.get("location")!).searchParams.get("code")!;
  const tokB = await (await token({ grant_type: "authorization_code", code: codeB, code_verifier: b.verifier, redirect_uri: REDIRECT })).json();

  await mcp(tokA.access_token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
  const walletA = await tool(tokA.access_token, "find_my_vouchers");
  const walletB = await tool(tokB.access_token, "find_my_vouchers");
  await check("person A sees only A's wallet (Lumen Jewels, Dewdrop, Trailhead)", () => {
    assert.deepEqual(walletA.vouchers_that_fit.map((v: any) => v.brand).sort(), ["Dewdrop Skin", "Lumen Jewels", "Trailhead Gear"]);
  });
  await check("person B sees only B's wallet (Bloom & Petal, Loomcraft, NestHome)", () => {
    assert.deepEqual(walletB.vouchers_that_fit.map((v: any) => v.brand).sort(), ["Bloom & Petal", "Loomcraft", "NestHome"]);
  });

  await check("links record which assistant sent the shopper (utm_medium=claude for a client registered as Claude)", () => {
    for (const v of walletA.vouchers_that_fit) assert.equal(new URL(v.redeem_link).searchParams.get("utm_medium"), "claude");
  });

  const recB = await tool(tokB.access_token, "recommend_for_me");
  await check("person B's recommendations come from B's own activity: wait for the NestHome sale", () => {
    assert.ok(recB.better_to_wait.some((w: any) => w.brand === "NestHome"));
    assert.ok(!JSON.stringify(recB).includes("Lumen Jewels cart"));
  });

  await tool(tokA.access_token, "remember_for_me", { kind: "occasion", text: "Anniversary", date: "2027-02-14" });
  const listB = await tool(tokB.access_token, "my_saved_list");
  await check("what A asks to remember is not visible to B", () => assert.equal(listB.saved.length, 0));

  const meA = await tool(tokA.access_token, "whoami");
  const meB = await tool(tokB.access_token, "whoami");
  await check("whoami: identity comes from the token (masked phone, actor id), different per person", () => {
    assert.equal(meA.phone, "90******01");
    assert.equal(meB.phone, "90******02");
    assert.match(meA.actor_id, /^sm_[0-9a-f]{16}$/);
    assert.notEqual(meA.actor_id, meB.actor_id);
    assert.ok(meA.scopes.includes("wallet") && meA.token_expires_in_minutes > 50);
  });

  const { signBackendToken, verifyBackendToken, identityFor } = { ...(await import("../src/identity/backend-token.ts")), ...(await import("../src/identity/identity.ts")) };
  await check("backend token: verifies, carries the actor id and not the phone, rejects tampering and expiry", () => {
    const t = signBackendToken(identityFor("9000000001"));
    assert.equal(verifyBackendToken(t).actorId, meA.actor_id);
    assert.ok(!Buffer.from(t.split(".")[1], "base64url").toString().includes("9000000001"));
    const [h, b, sg] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(b, "base64url").toString()), sub: "sm_other" })).toString("base64url");
    assert.throws(() => verifyBackendToken(`${h}.${forged}.${sg}`));
    assert.throws(() => verifyBackendToken(t, Math.floor(Date.now() / 1000) + 120));
  });

  const refreshed = await (await token({ grant_type: "refresh_token", refresh_token: tokA.refresh_token })).json();
  await check("refresh token issues a working new access token", async () => {
    assert.ok(refreshed.access_token);
    const w = await tool(refreshed.access_token, "find_my_vouchers");
    assert.ok(w.vouchers_that_fit.some((v: any) => v.brand === "Lumen Jewels"));
  });

  const nu = await signIn("9876543210");
  const nuCode = new URL(nu.login.headers.get("location")!).searchParams.get("code")!;
  const nuTok = await (await token({ grant_type: "authorization_code", code: nuCode, code_verifier: nu.verifier, redirect_uri: REDIRECT, resource: `${BASE}/mcp` })).json();
  const nuMe = await tool(nuTok.access_token, "whoami");
  const nuWallet = await tool(nuTok.access_token, "find_my_vouchers");
  await check("any phone authenticates, but a new number gets an empty wallet, not anyone else's", () => {
    assert.equal(nuMe.phone, "98******10");
    assert.equal(nuWallet.vouchers_that_fit.length, 0);
  });
  await tool(nuTok.access_token, "remember_for_me", { kind: "wishlist", text: "new user item" });
  const aSaved = await tool(tokA.access_token, "my_saved_list");
  await check("a new number's saved items are not visible to demo person A", () => assert.ok(!JSON.stringify(aSaved).includes("new user item")));

  let ipBlocked = "";
  for (let i = 0; i < 14 && !ipBlocked.includes("Too many code requests"); i++) ipBlocked = (await begin("9999999999")).sendHtml;
  await check("too many code requests from one address are blocked", () => assert.match(ipBlocked, /Too many code requests/));

  const forged = await mcp("made-up-token", "tools/list", {});
  await check("a made-up token gets 401", () => assert.equal(forged.res.status, 401));

  console.log(`\n${passed} OAuth checks passed.`);
} finally {
  server.kill();
}
