import { maskPhone } from "../identity/identity.ts";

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
  <div class="demo">Any 10-digit number works. 9000000001 and 9000000002 have demo vouchers.</div>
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
