// Every link the connector hands out goes through here, so attribution is consistent and
// matches what the Unloq Offer SDK reads when the shopper lands on the brand's store:
//   utm_source=unloq             required, or the SDK ignores the visit
//   utm_term=base64(offer id)    the SDK decodes it and shows that exact voucher on landing
//   utm_medium                   recorded as the visit's source: which assistant sent them
//   utm_campaign=ai_friend       must not reuse oc_1, hsbc_1, kotak_1, axis_1, mmt_1, apb_1,
//                                sib_1 or mk_1, which switch on other landing flows
//   utm_content                  which tool and which card, for click-through by placement
//   placement=ai_chat            same key the thank-you widget uses (placement=thank_you_page)
// The base is the backend's redeem URL when a voucher applies. Nothing identifying the person
// (phone, hashed phone, tokens) is ever added.

export const UNLOQ_AI_CAMPAIGN = "ai_friend";
const RESERVED_CAMPAIGNS = new Set(["oc_1", "hsbc_1", "kotak_1", "axis_1", "mmt_1", "apb_1", "sib_1", "mk_1"]);

export type LinkSource = { assistant?: string; tool: string; position?: number };

export function assistantMedium(assistant?: string) {
  const a = (assistant ?? "").toLowerCase();
  if (a.includes("claude") || a.includes("anthropic")) return "claude";
  if (a.includes("chatgpt") || a.includes("openai")) return "chatgpt";
  if (a.includes("gemini")) return "gemini";
  return "ai_assistant";
}

export function encodeOfferId(offerId: string) {
  return Buffer.from(offerId, "utf8").toString("base64");
}

export function trackedLink(baseUrl: string, source: LinkSource, offerId?: string | null) {
  const url = new URL(baseUrl);
  if (RESERVED_CAMPAIGNS.has(UNLOQ_AI_CAMPAIGN)) throw new Error("utm_campaign collides with a landing flow");
  url.searchParams.set("utm_source", "unloq");
  url.searchParams.set("utm_medium", assistantMedium(source.assistant));
  url.searchParams.set("utm_campaign", UNLOQ_AI_CAMPAIGN);
  url.searchParams.set("utm_content", source.position ? `${source.tool}_${source.position}` : source.tool);
  if (offerId) url.searchParams.set("utm_term", encodeOfferId(offerId));
  else url.searchParams.delete("utm_term");
  url.searchParams.set("placement", "ai_chat");
  return url.toString();
}
