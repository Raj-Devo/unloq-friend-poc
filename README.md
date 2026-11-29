# Unloq friend: connector prototype

An MCP connector that makes Claude (and ChatGPT) act as "the friend who knows every deal". The person
signs in with their phone number, and from then on the assistant can see their Unloq vouchers and ask
**Unloq's intelligence layer** what matters for them right now: a pendant still sitting in their cart,
a sunscreen about to run out, a voucher about to expire, a purchase at one brand that unlocks something
they've been browsing at another, or a sale worth waiting for. Every recommendation comes from Unloq's
own data, never from the person's chats.

Demo data throughout; all brands, people and offers are fictional. The intelligence layer is a mock with simple, explainable rules, standing in for Unloq's real service.

## Run the demo (Claude)

```sh
brew install cloudflared          # once
npm install                       # once; if ~/.npm errors, add --cache /tmp/npm-cache
./start.sh --reset                # stops old tunnel/server, starts new ones, prints the URL to paste
```

1. Claude → Settings → Connectors → Add custom connector → paste the printed `https://…/mcp` URL.
2. Claude opens the Unloq sign-in page. Use `9000000001` (person A) or `9000000002` (person B). The code is printed in the connector's terminal as a mock SMS.
3. In a new chat, make sure Unloq is switched on in the tools menu.

Keep the terminal open. A new run gives a new URL, so re-add the connector after restarting.

## Demo script

| Say | What to point out |
|---|---|
| "Any good deals for me this week?" | Unloq's picks: the pendant left in the cart at ₹1,499 with the voucher expiring 6 Dec, sunscreen running out, "wait, the shirts sale starts in 5 days". Cards show why. |
| "Which niacinamide serum should I get for oily skin?" | Mentions that buying it unlocks ₹500 at Loomcraft *because Unloq knows they've been looking at linen shirts*. Nothing was said about shirts in the chat. |
| "I'll take the Heart Halo pendant. Cheapest way to pay? I have an Axis credit card." | ₹2,499 → ₹1,350 with the voucher and the card offer, and a checkout link. |
| "Done, I ordered the Dewdrop serum for ₹649." then "So what about shirts?" | The ₹500 Loomcraft voucher lands in the wallet and gets used. Two conversions from one chat. |
| "My father passed away last week." | Unloq stays out of it. |
| Disconnect, sign in as 9000000002, ask "Should I buy that mattress I was looking at?" | Different person, different wallet and activity: "wait for the 12 Dec sale". |

## Tests

```sh
node test/smoke.ts               # 19 checks: tools, maths, no codes leak, intelligence picks
node test/oauth-flow.ts          # 23 checks: OTP flow and limits, OAuth, per-person data, backend token
WIDGET_TOOL=recommend_for_me node test/widget-render.mjs <path-to-playwright> out.png
node eval/run.ts                 # 40 conversations through Claude with the connector, plus a reviewer
node eval/signals-report.ts      # what Unloq learns: structured needs only, never chat text
```

`eval/run.ts` uses the Claude Code CLI, so it bills to whoever is logged in to `claude` (under $1 a run).

## Structure

```
index.ts                  entry: HTTP connector, or --stdio
src/
  config.ts               env and runtime paths
  app.ts                  express app: logging, sign-in routes, /mcp
  middleware/             request logger, bearer auth (phone from the verified token)
  auth/                   OAuth provider, login routes, login page
  identity/               phone to actor id, connector-signed backend token
  mcp/                    server wiring, request handler, resources, prompts
  tools/                  one file per tool, plus shared context
  services/               friend, intelligence, wallet source, signals
  mocks/                  everything fake: data/, backend/ (wallet), sms.ts
  ui/                     product cards shown in the chat
test/  eval/  scripts/  demo/
```

- **Sign-in** (`src/auth/`): OAuth with dynamic client registration, PKCE and rotating refresh
  tokens, the flow Claude and ChatGPT require. The login is two steps: send a random 6-digit code
  (printed in the terminal as a mock SMS), then verify it. Any 10-digit number can sign in. Limits:
  one code per phone per minute, 5 requests per minute per address, the code burns after 5 wrong
  tries, 5-minute expiry. Production would call Unloq's SendOtp and ValidateOtp instead.
- **Identity** (`src/identity/`): the verified phone is stored against the access token (the
  assistant only holds an opaque token). Each request resolves to a phone and a serving_meta actor
  id. Backend calls carry a 60-second JWT signed by the connector with the actor id only, never the
  phone and never the assistant's token. `whoami` shows who is signed in.
- **Authorisation**: numbers without demo data get an empty wallet. 8905464493 has person A's demo data. `UNLOQ_EXTRA_DEMO_PHONES=<numbers>`
  gives extra numbers person A's demo data.
- **Tools** (`src/tools/`): `recommend_for_me`, `find_my_vouchers`, `find_deals`, `best_way_to_pay`,
  `remember_for_me`, `my_saved_list`, `record_order`, `whoami`.
- **Intelligence** (`src/services/intelligence.ts`, data in `src/mocks/data/activity.ts`): ranks vouchers by intent
  (cart, visits, restock timing, expiry), picks cross-brand pairings only when the person has shown
  interest in the second brand, and finds things worth waiting for. Every score carries its reasons.
- **Product cards** (`src/ui/deals-widget.ts`): MCP Apps view rendered inside the chat, in the Unloq
  widget style (purple accent, ticket-style voucher, expiry pill). Each card leads with a reason that is
  true of that exact product, then the price you pay, the voucher as a ticket, a progress bar when you're
  just under a voucher's minimum, and one action. At most three cards, follows the host's light/dark theme.
  Card data and links travel in the result's `_meta`, never in the model's context.
- **Redeem links** (`src/services/redeem-link.ts`): every link starts from the backend's redeem URL and
  adds the attribution the Unloq Offer SDK reads on the brand's store: `utm_source=unloq`,
  `utm_term=base64(offer id)` (opens that voucher on landing), `utm_medium` = which assistant
  (`claude`, `chatgpt`, …, from the client name it registered with), `utm_campaign=ai_friend`
  (avoids the campaigns that switch on other landing flows), `utm_content` = tool and card position,
  `placement=ai_chat`. Nothing identifying the person is ever added.
- **Data rules**: codes and pins never leave the server; only structured needs are logged
  (`runtime/signals.jsonl`), never conversation text.
