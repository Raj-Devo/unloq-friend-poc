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
const server = spawn(process.execPath, [new URL("../src/http.ts", import.meta.url).pathname], {
  env: { ...process.env, PORT: "8788", PUBLIC_URL: BASE, UNLOQ_POC_DATA_DIR: mkdtempSync(join(tmpdir(), "unloq-oauth-")) },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise<void>((ok) => server.stdout!.on("data", (d) => String(d).includes("listening") && ok()));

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

  async function signIn(phone: string, otp: string) {
    const verifier = b64url(randomBytes(32));
    const challenge = b64url(createHash("sha256").update(verifier).digest());
    const auth = new URL(asMeta.authorization_endpoint);
    Object.entries({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "s123", scope: "wallet offline_access", resource: `${BASE}/mcp` })
      .forEach(([k, v]) => auth.searchParams.set(k, v));
    const page = await (await fetch(auth, { redirect: "manual" })).text();
    const requestId = page.match(/name="request_id" value="([^"]+)"/)?.[1];
    assert.ok(requestId, "login page has a request id");
    const login = await fetch(`${BASE}/login`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ request_id: requestId!, phone, otp }) });
    return { login, verifier };
  }
  async function token(params: Record<string, string>) {
    return fetch(asMeta.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: reg.client_id, ...params }) });
  }

  const wrong = await signIn("9000000001", "000000");
  await check("wrong OTP is rejected on the login page", () => assert.equal(wrong.login.status, 400));
  const unknown = await signIn("9999999999", "123456");
  await check("unknown phone is rejected", () => assert.equal(unknown.login.status, 400));

  const a = await signIn("9000000001", "123456");
  const redirectA = new URL(a.login.headers.get("location")!);
  await check("correct OTP redirects to the assistant's callback with code and state", () => {
    assert.equal(a.login.status, 302);
    assert.equal(`${redirectA.origin}${redirectA.pathname}`, REDIRECT);
    assert.equal(redirectA.searchParams.get("state"), "s123");
  });
  const badPkce = await token({ grant_type: "authorization_code", code: redirectA.searchParams.get("code")!, code_verifier: "not-the-verifier", redirect_uri: REDIRECT });
  await check("token exchange fails with the wrong PKCE verifier", () => assert.equal(badPkce.status, 400));

  const a2 = await signIn("9000000001", "123456");
  const codeA = new URL(a2.login.headers.get("location")!).searchParams.get("code")!;
  const tokA = await (await token({ grant_type: "authorization_code", code: codeA, code_verifier: a2.verifier, redirect_uri: REDIRECT, resource: `${BASE}/mcp` })).json();
  await check("token exchange returns access and refresh tokens", () => assert.ok(tokA.access_token && tokA.refresh_token));

  const b = await signIn("9000000002", "123456");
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

  const recB = await tool(tokB.access_token, "recommend_for_me");
  await check("person B's recommendations come from B's own activity: wait for the NestHome sale", () => {
    assert.ok(recB.better_to_wait.some((w: any) => w.brand === "NestHome"));
    assert.ok(!JSON.stringify(recB).includes("Lumen Jewels cart"));
  });

  await tool(tokA.access_token, "remember_for_me", { kind: "occasion", text: "Anniversary", date: "2027-02-14" });
  const listB = await tool(tokB.access_token, "my_saved_list");
  await check("what A asks to remember is not visible to B", () => assert.equal(listB.saved.length, 0));

  const refreshed = await (await token({ grant_type: "refresh_token", refresh_token: tokA.refresh_token })).json();
  await check("refresh token issues a working new access token", async () => {
    assert.ok(refreshed.access_token);
    const w = await tool(refreshed.access_token, "find_my_vouchers");
    assert.ok(w.vouchers_that_fit.some((v: any) => v.brand === "Lumen Jewels"));
  });

  const forged = await mcp("made-up-token", "tools/list", {});
  await check("a made-up token gets 401", () => assert.equal(forged.res.status, 401));

  console.log(`\n${passed} OAuth checks passed.`);
} finally {
  server.kill();
}
