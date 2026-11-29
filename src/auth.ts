// OAuth 2.1 for the connector, the way ChatGPT and Claude expect it: dynamic client
// registration, PKCE (S256), authorization code + refresh token, protected resource metadata.
// The login step is Unloq's phone OTP. In this POC the OTP is a fixed demo code and the phone
// numbers are demo accounts; production would call Unloq's OTP service instead.
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Response } from "express";
import type { OAuthServerProvider, AuthorizationParams } from "@modelcontextprotocol/sdk/server/auth/provider.js";
import type { OAuthRegisteredClientsStore } from "@modelcontextprotocol/sdk/server/auth/clients.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type { OAuthClientInformationFull, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { InvalidGrantError, InvalidTokenError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { DEMO_USERS } from "./data/demo-data.ts";
import { identityFor, maskPhone } from "./identity.ts";

const ACCESS_TTL_S = 60 * 60;
const REFRESH_TTL_S = 30 * 24 * 60 * 60;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = Number(process.env.UNLOQ_OTP_RESEND_MS ?? 60 * 1000);
const OTP_MAX_FAILS = 5;
const IP_SEND_LIMIT = Number(process.env.UNLOQ_IP_SEND_LIMIT ?? 5);
const IP_WINDOW_MS = 60 * 1000;
const token = () => randomBytes(24).toString("base64url");
type Otp = { code: string; expiresAt: number; sentAt: number; fails: number };

type Pending = { client: OAuthClientInformationFull; params: AuthorizationParams; createdAt: number };
type Code = { clientId: string; phone: string; params: AuthorizationParams; expiresAt: number };
type Access = { clientId: string; phone: string; scopes: string[]; expiresAt: number; resource?: string };
type Refresh = { clientId: string; phone: string; scopes: string[]; expiresAt: number };

type State = {
  clients: Record<string, OAuthClientInformationFull>;
  access: Record<string, Access>;
  refresh: Record<string, Refresh>;
};

export class UnloqOAuthProvider implements OAuthServerProvider {
  private pending = new Map<string, Pending>();
  private completed = new Map<string, { redirect: string; at: number }>();
  private codes = new Map<string, Code>();
  private otps = new Map<string, Otp>();
  private ipSends = new Map<string, number[]>();
  private state: State;
  private statePath: string;

  constructor(statePath: string) {
    this.statePath = statePath;
    this.state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : { clients: {}, access: {}, refresh: {} };
  }
  private save() {
    writeFileSync(this.statePath, JSON.stringify(this.state, null, 2));
  }

  get clientsStore(): OAuthRegisteredClientsStore {
    return {
      getClient: (id) => this.state.clients[id],
      registerClient: (client) => {
        const full = { ...client, client_id: randomUUID(), client_id_issued_at: Math.floor(Date.now() / 1000) } as OAuthClientInformationFull;
        this.state.clients[full.client_id] = full;
        this.save();
        console.log(`[auth] registered client "${full.client_name ?? "unnamed"}" redirect=${(full.redirect_uris ?? []).join(",")}`);
        return full;
      },
    };
  }

  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response) {
    const requestId = randomUUID();
    this.pending.set(requestId, { client, params, createdAt: Date.now() });
    res.status(200).type("html").send(loginPage({ requestId, appName: client.client_name ?? "your AI assistant" }));
  }

  private pendingFor(requestId: string) {
    const p = this.pending.get(requestId);
    return p && Date.now() - p.createdAt <= 10 * 60 * 1000 ? p : undefined;
  }

  // Step 1: send a one-time code to the phone. The POC prints the SMS in the server terminal.
  sendOtp(requestId: string, phone: string, ip: string): { phone: string; appName: string } | { error: string; appName: string } {
    const p = this.pendingFor(requestId);
    if (!p) return { error: "This sign-in link expired. Start again from your assistant.", appName: "" };
    const appName = p.client.client_name ?? "your AI assistant";
    const now = Date.now();
    const recent = (this.ipSends.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS);
    if (recent.length >= IP_SEND_LIMIT) return { error: "Too many code requests. Try again in a minute.", appName };
    this.ipSends.set(ip, [...recent, now]);
    const phone10 = phone.replace(/\D/g, "").slice(-10);
    if (phone10.length !== 10) return { error: "Enter your 10-digit mobile number.", appName };
    if (!DEMO_USERS[phone10]) return { error: "No Unloq vouchers found for that number. Demo numbers: 9000000001 or 9000000002.", appName };
    const existing = this.otps.get(phone10);
    if (existing && now - existing.sentAt < OTP_RESEND_MS) return { error: "Wait a minute before asking for another code.", appName };
    const code = process.env.UNLOQ_DEMO_OTP ?? String(randomInt(100000, 1000000));
    this.otps.set(phone10, { code, expiresAt: now + OTP_TTL_MS, sentAt: now, fails: 0 });
    console.log(`\n┌─ MOCK SMS ─────────────────────────\n│ To ${phone10}: your Unloq code is ${code}\n└────────────────────────────────────\n`);
    return { phone: phone10, appName };
  }

  // Step 2: check the code. Returns the redirect back to the assistant, or an error for the page.
  completeLogin(requestId: string, phone: string, otp: string): { redirect: string } | { error: string; appName: string; phone?: string } {
    const done = this.completed.get(requestId);
    if (done && Date.now() - done.at < 10 * 60 * 1000) return { redirect: done.redirect };
    const p = this.pendingFor(requestId);
    if (!p) return { error: "This sign-in link expired. Start again from your assistant.", appName: "" };
    const appName = p.client.client_name ?? "your AI assistant";
    const phone10 = phone.replace(/\D/g, "").slice(-10);
    const entry = this.otps.get(phone10);
    if (entry && entry.fails >= OTP_MAX_FAILS) return { error: "Too many wrong codes. Wait a minute, then ask for a new one.", appName };
    if (!entry || entry.expiresAt < Date.now()) return { error: "That code expired. Go back and ask for a new one.", appName };
    if (otp.trim() !== entry.code) {
      entry.fails += 1;
      if (entry.fails >= OTP_MAX_FAILS) return { error: "Too many wrong codes. Wait a minute, then ask for a new one.", appName };
      return { error: "That code is not right. Check the SMS and try again.", appName, phone: phone10 };
    }
    this.otps.delete(phone10);
    this.pending.delete(requestId);
    const code = token();
    this.codes.set(code, { clientId: p.client.client_id, phone: phone10, params: p.params, expiresAt: Date.now() + 60 * 1000 });
    const url = new URL(p.params.redirectUri);
    url.searchParams.set("code", code);
    if (p.params.state) url.searchParams.set("state", p.params.state);
    console.log(`[auth] ${DEMO_USERS[phone10]!.label} (${maskPhone(phone10)}) signed in for ${appName}`);
    this.completed.set(requestId, { redirect: url.toString(), at: Date.now() });
    return { redirect: url.toString() };
  }

  async challengeForAuthorizationCode(_client: OAuthClientInformationFull, code: string) {
    const c = this.codes.get(code);
    if (!c) throw new InvalidGrantError("Unknown authorization code");
    return c.params.codeChallenge;
  }

  async exchangeAuthorizationCode(client: OAuthClientInformationFull, code: string): Promise<OAuthTokens> {
    const c = this.codes.get(code);
    if (!c || c.clientId !== client.client_id || c.expiresAt < Date.now()) throw new InvalidGrantError("Invalid or expired authorization code");
    this.codes.delete(code);
    return this.issue(client.client_id, c.phone, c.params.scopes ?? ["wallet"], c.params.resource?.href);
  }

  async exchangeRefreshToken(client: OAuthClientInformationFull, refreshToken: string): Promise<OAuthTokens> {
    const r = this.state.refresh[refreshToken];
    if (!r || r.clientId !== client.client_id || r.expiresAt < Date.now() / 1000) throw new InvalidGrantError("Invalid refresh token");
    delete this.state.refresh[refreshToken];
    return this.issue(client.client_id, r.phone, r.scopes);
  }

  async verifyAccessToken(t: string): Promise<AuthInfo> {
    const a = this.state.access[t];
    if (!a || a.expiresAt < Date.now() / 1000) throw new InvalidTokenError("Invalid or expired token");
    return { token: t, clientId: a.clientId, scopes: a.scopes, expiresAt: a.expiresAt, extra: { phone: a.phone, ...identityFor(a.phone) } };
  }

  async revokeToken(_client: OAuthClientInformationFull, request: { token: string }) {
    delete this.state.access[request.token];
    delete this.state.refresh[request.token];
    this.save();
  }

  private issue(clientId: string, phone: string, scopes: string[], resource?: string): OAuthTokens {
    const now = Math.floor(Date.now() / 1000);
    const access = token();
    const refresh = token();
    this.state.access[access] = { clientId, phone, scopes, expiresAt: now + ACCESS_TTL_S, resource };
    this.state.refresh[refresh] = { clientId, phone, scopes, expiresAt: now + REFRESH_TTL_S };
    this.save();
    return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: scopes.join(" ") };
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function loginPage(o: { requestId: string; appName: string; error?: string; phone?: string; step?: "phone" | "code" }) {
  const codeStep = o.step === "code" && !!o.phone;
  const body = codeStep
    ? `<form method="post" action="/login" onsubmit="this.querySelector('button').disabled=true">
  <input type="hidden" name="request_id" value="${esc(o.requestId)}">
  <input type="hidden" name="phone" value="${esc(o.phone!)}">
  <p>We sent a code to ${esc(maskPhone(o.phone!))}.</p>
  <label for="otp">Code</label>
  <input id="otp" name="otp" inputmode="numeric" autocomplete="one-time-code" placeholder="6-digit code" autofocus required>
  <div class="demo">Demo: the SMS is printed in the connector's terminal.</div>
  ${o.error ? `<div class="err">${esc(o.error)}</div>` : ""}
  <button type="submit">Allow access</button>
</form>`
    : `<form method="post" action="/login/send" onsubmit="this.querySelector('button').disabled=true">
  <input type="hidden" name="request_id" value="${esc(o.requestId)}">
  <label for="phone">Mobile number</label>
  <input id="phone" name="phone" inputmode="numeric" autocomplete="tel" placeholder="10-digit number" value="${esc(o.phone ?? "")}" autofocus required>
  <div class="demo">Demo numbers: 9000000001 or 9000000002.</div>
  ${o.error ? `<div class="err">${esc(o.error)}</div>` : ""}
  <button type="submit">Send code</button>
</form>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in to Unloq</title>
<style>
  :root{--bg:#f6f5f2;--card:#fff;--ink:#1d1b18;--muted:#6b665e;--line:#e4e0d8;--accent:#1f6f5c;--err:#a33a2b}
  @media (prefers-color-scheme:dark){:root{--bg:#141311;--card:#1d1c19;--ink:#f1eee8;--muted:#a39d92;--line:#34312b;--accent:#5fbfa4;--err:#f08a7a}}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;display:grid;place-items:center;min-height:100vh;padding:16px}
  main{background:var(--card);border:1px solid var(--line);border-radius:14px;max-width:400px;width:100%;padding:28px}
  h1{font-size:22px;margin:0 0 6px}p{color:var(--muted);margin:0 0 18px}
  label{display:block;font-size:14px;font-weight:600;margin:14px 0 6px}
  input{width:100%;font-size:16px;padding:12px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--ink)}
  button{margin-top:20px;width:100%;font-size:16px;font-weight:600;padding:12px;border:0;border-radius:10px;background:var(--accent);color:#fff;cursor:pointer}
  .consent{font-size:13px;margin-top:18px;border-top:1px solid var(--line);padding-top:14px}
  .err{color:var(--err);font-size:14px;margin-top:10px}.demo{font-size:13px;margin-top:6px;color:var(--muted)}
</style></head><body><main>
<h1>Sign in to Unloq</h1>
<p>${esc(o.appName)} wants to use your Unloq vouchers.</p>
${body}
<div class="consent">${esc(o.appName)} will see your vouchers and Unloq offers, and can save things you ask it to remember. Unloq never sees your conversations. You can disconnect at any time from your assistant's settings.</div>
</main></body></html>`;
}
