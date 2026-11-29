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
npm run demo -- --reset           # starts tunnel + connector, prints the URL to paste
```

1. Claude → Settings → Connectors → Add custom connector → paste the printed `https://…/mcp` URL.
2. Claude opens the Unloq sign-in page. Use `9000000001` (person A) or `9000000002` (person B), OTP `123456`.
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
node test/smoke.ts               # 20 checks: tools, maths, no codes leak, intelligence picks
node test/oauth-flow.ts          # 15 checks: the OAuth flow Claude/ChatGPT run, per-person data
WIDGET_TOOL=recommend_for_me node test/widget-render.mjs <path-to-playwright> out.png
node eval/run.ts                 # 40 conversations through Claude with the connector, plus a reviewer
node eval/discovery.ts           # is Unloq found without being named? 14 questions, tool search on, a rival deals connector installed
node eval/signals-report.ts      # what Unloq learns: structured needs only, never chat text
```

`eval/run.ts` uses the Claude Code CLI, so it bills to whoever is logged in to `claude` (under $1 a run).

## How it fits together

- **Sign-in** (`src/auth.ts`): OAuth with dynamic client registration, PKCE and refresh tokens, the
  flow Claude and ChatGPT require. The login step is phone + OTP; the verified phone number goes into
  the access token and is the only way the server knows who it is talking to. Demo OTP for now;
  production would call Unloq's OTP service.
- **Tools** (`src/server.ts`): `recommend_for_me`, `find_my_vouchers`, `find_deals`, `best_way_to_pay`,
  `bank_and_card_offers`, `remember_for_me`, `my_saved_list`, `record_order`, plus three starter prompts.
- **Discoverability**: server and tool descriptions use the words shoppers use (deals, coupons, bank offers,
  best price). `eval/discovery.ts` measures whether the assistant finds Unloq unprompted; directory listing
  copy is in `listing/LISTING.md`.
- **Intelligence** (`src/intelligence.ts`, data in `src/data/activity.ts`): ranks vouchers by intent
  (cart, visits, restock timing, expiry), picks cross-brand pairings only when the person has shown
  interest in the second brand, and finds things worth waiting for. Every score carries its reasons.
- **Product cards** (`src/ui/deals-widget.ts`): MCP Apps view rendered inside the chat. Links go only
  to the cards, not to the model, which keeps replies from sounding like ads.
- **Data rules**: codes and pins never leave the server; only structured needs are logged
  (`runtime/signals.jsonl`), never conversation text.
