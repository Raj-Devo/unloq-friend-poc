import {
  BRANDS, PRODUCTS, NETWORK_OFFERS, PAYMENT_OFFERS, UNLOCK_REWARDS, UPCOMING_SALES, DEMO_TODAY,
  type Category,
} from "../mocks/data/demo-data.ts";
import type { WalletSource } from "./wallet-source.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Intelligence } from "./intelligence.ts";
import { trackedLink } from "./redeem-link.ts";

const DAY = 24 * 60 * 60 * 1000;
const today = () => new Date(`${DEMO_TODAY}T12:00:00+05:30`);
const dayNumber = (isoDate: string) => Date.UTC(+isoDate.slice(0, 4), +isoDate.slice(5, 7) - 1, +isoDate.slice(8, 10)) / DAY;
const daysUntil = (iso: string) => dayNumber(iso.slice(0, 10)) - dayNumber(DEMO_TODAY);
const daysSince = (iso: string) => dayNumber(DEMO_TODAY) - dayNumber(iso.slice(0, 10));
const brandById = (id: string) => BRANDS.find((b) => b.id === id);
const brandByDomain = (domain: string) => BRANDS.find((b) => b.websiteDomain === domain);
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export type WalletVoucher = {
  voucherId: string;
  brandId: string;
  brand: string;
  categories: Category[];
  value: string;
  flatInr: number | null;
  percent: number | null;
  capInr: number | null;
  minOrderInr: number;
  expiresOn: string;
  daysLeft: number;
  collectedAt: string | null;
  redeemLink: string;
};

// Normalises the wallet response. Codes and pins are dropped here on
// purpose: anything a tool returns ends up in the person's chat transcript.
export function normaliseWallet(res: any): WalletVoucher[] {
  const out: WalletVoucher[] = [];
  for (const g of res.giftVoucherDetails ?? []) {
    if (g.giftVoucherStatus !== "GIFT_VOUCHER_STATUS_ISSUED") continue;
    const r = g.giftVoucherReward?.giftVoucherOrderDiscountReward;
    const brand = brandByDomain(g.giftVoucherPartnerDetails?.websiteDomain);
    const flat = r?.flatDiscountMetadata?.flatDiscount ?? null;
    const pct = r?.percentageDiscountMetadata?.percentage ?? null;
    const cap = r?.percentageDiscountMetadata?.maxDiscountPerRedemption ?? null;
    const mov = r?.flatDiscountMetadata?.minOrderValue ?? r?.percentageDiscountMetadata?.minOrderValue ?? 0;
    out.push({
      voucherId: g.issuedConstructOfferDetails.offerId,
      brandId: brand?.id ?? g.giftVoucherPartnerDetails?.websiteDomain,
      brand: g.giftVoucherPartnerDetails?.name,
      categories: brand?.categories ?? [],
      value: flat != null ? `${inr(flat)} off` : `${pct}% off${cap ? ` up to ${inr(cap)}` : ""}`,
      flatInr: flat, percent: pct, capInr: cap, minOrderInr: mov ?? 0,
      expiresOn: g.giftVoucherApplicableTill.slice(0, 10),
      daysLeft: daysUntil(g.giftVoucherApplicableTill),
      collectedAt: g.giftVoucherDistributorDetails?.name ?? null,
      redeemLink: g.issuedConstructClaimDetails?.claimUrl,
    });
  }
  for (const d of res.instantDiscountVoucherDetails ?? []) {
    if (d.instantDiscountVoucherStatus !== "INSTANT_DISCOUNT_VOUCHER_STATUS_ISSUED") continue;
    const r = d.instantDiscountVoucherReward;
    const brand = brandByDomain(d.instantDiscountVoucherPartnerDetails?.websiteDomain);
    out.push({
      voucherId: d.issuedConstructOfferDetails.offerId,
      brandId: brand?.id ?? d.instantDiscountVoucherPartnerDetails?.websiteDomain,
      brand: d.instantDiscountVoucherPartnerDetails?.name,
      categories: brand?.categories ?? [],
      value: r.discountType === "DISCOUNT_TYPE_FLAT" ? `${inr(r.flatDiscount)} off` : `${r.percentage}% off${r.maxDiscountPerRedemption ? ` up to ${inr(r.maxDiscountPerRedemption)}` : ""}`,
      flatInr: r.flatDiscount, percent: r.percentage, capInr: r.maxDiscountPerRedemption, minOrderInr: r.minOrderValue ?? 0,
      expiresOn: d.instantDiscountVoucherApplicableTill.slice(0, 10),
      daysLeft: daysUntil(d.instantDiscountVoucherApplicableTill),
      collectedAt: null,
      redeemLink: d.issuedConstructClaimDetails?.claimUrl,
    });
  }
  return out.filter((v) => v.daysLeft >= 0);
}

function voucherDiscount(v: { flatInr: number | null; percent: number | null; capInr: number | null; minOrderInr: number }, total: number) {
  if (total < v.minOrderInr) return 0;
  if (v.flatInr != null) return Math.min(v.flatInr, total);
  const raw = Math.floor((total * (v.percent ?? 0)) / 100);
  return v.capInr ? Math.min(raw, v.capInr) : raw;
}

import type { Purchase } from "./intelligence.ts";
export type { Purchase };

function recentInCategories(history: Purchase[], categories: Category[]) {
  return history.filter((p) => categories.includes(p.category)).map((p) => ({
    brand: brandById(p.brandId)?.name, product: p.product, boughtDaysAgo: daysSince(p.orderedOn),
  }));
}

export class Friend {
  source: WalletSource;
  statePath: string | null;
  history: Purchase[];
  intel: Intelligence;
  extraVouchers: WalletVoucher[] = [];
  assistant?: string;
  constructor(source: WalletSource, statePath: string | null = null, history: Purchase[] = [], intel?: Intelligence, assistant?: string) {
    this.source = source;
    this.assistant = assistant;
    this.history = history;
    this.intel = intel ?? new Intelligence({ personalisationConsent: false, visits: [], carts: [], voucherEvents: [] }, history);
    this.statePath = statePath;
    if (statePath && existsSync(statePath)) this.extraVouchers = JSON.parse(readFileSync(statePath, "utf8"));
  }
  private persist() {
    if (this.statePath) writeFileSync(this.statePath, JSON.stringify(this.extraVouchers, null, 2));
  }

  // A link to the brand for this card: the backend's redeem URL when a voucher applies, else the
  // brand's store, with attribution added in one place.
  private linkTo(brandDomain: string, voucher: WalletVoucher | undefined, tool: string, position: number) {
    const base = voucher?.redeemLink || `https://${brandDomain}/`;
    return trackedLink(base, { assistant: this.assistant, tool, position }, voucher?.voucherId);
  }

  // What a product card shows. Goes only to the card view, never into the model's context.
  private card(o: {
    brand: { name: string; websiteDomain: string }; product: { name: string; priceInr: number; goodFor: string; deliveryDays: number };
    voucher?: WalletVoucher; discount: number; reason?: string; unlocks?: string | null; arrivesInTime?: boolean | null; tool: string; position: number;
  }) {
    const gap = o.voucher && o.discount === 0 && o.voucher.minOrderInr > o.product.priceInr
      ? { voucher_value: o.voucher.value, min_order_inr: o.voucher.minOrderInr, cart_inr: o.product.priceInr, needed_inr: o.voucher.minOrderInr - o.product.priceInr }
      : null;
    return {
      brand: o.brand.name,
      product: o.product.name,
      good_for: o.product.goodFor,
      reason: o.reason ?? null,
      price_inr: o.product.priceInr,
      final_price_inr: o.product.priceInr - o.discount,
      saving_inr: o.discount,
      voucher: o.voucher && o.discount > 0 ? { value: o.voucher.value, expires_on: o.voucher.expiresOn, days_left: o.voucher.daysLeft } : null,
      min_order_gap: gap,
      arrives_in_days: o.product.deliveryDays,
      arrives_in_time: o.arrivesInTime ?? null,
      unlocks: o.unlocks ?? null,
      action: o.voucher && o.discount > 0 ? "redeem" : "view",
      link: this.linkTo(o.brand.websiteDomain, o.voucher, o.tool, o.position),
    };
  }

  async wallet() {
    const res = await this.source.fetchIssued();
    return [...normaliseWallet(res), ...this.extraVouchers];
  }

  async findMyVouchers(args: { categories: Category[]; budgetInr?: number }) {
    const all = await this.wallet();
    const fitting = all.filter((v) => v.categories.some((c) => args.categories.includes(c)));
    const others = all.filter((v) => !fitting.includes(v));
    const describe = (v: WalletVoucher) => ({
      voucher_id: v.voucherId,
      why_it_matters_now: this.intel.scoreVoucher(v, args.categories).reasons.slice(0, 2),
      brand: v.brand,
      value: v.value,
      min_order: v.minOrderInr ? inr(v.minOrderInr) : "none",
      expires_on: v.expiresOn,
      days_left: v.daysLeft,
      collected_from: v.collectedAt ? `collected after an order at ${v.collectedAt}` : "collected in Unloq",
      redeem_link: trackedLink(v.redeemLink, { assistant: this.assistant, tool: "find_my_vouchers" }, v.voucherId),
    });
    return {
      vouchers_that_fit: fitting
        .map((v) => ({ v, s: this.intel.scoreVoucher(v, args.categories).score }))
        .sort((a, b) => b.s - a.s || a.v.daysLeft - b.v.daysLeft)
        .map(({ v }) => describe(v)),
      other_vouchers_in_wallet: others.map((v) => ({ brand: v.brand, value: v.value, expires_on: v.expiresOn })),
      recently_bought_in_these_categories: recentInCategories(this.history, args.categories),
      how_a_friend_uses_this: "Answer the person's actual need first. Mention a voucher only if it helps with what they asked, at most one or two. No urgency beyond the real expiry date. Codes are never shown; the redeem link applies the voucher.",
    };
  }

  async findDeals(args: { categories: Category[]; budgetInr?: number; neededBy?: string }) {
    const wallet = await this.wallet();
    const daysToDeadline = args.neededBy ? daysUntil(`${args.neededBy}T23:59:59+05:30`) : null;
    const products = PRODUCTS.filter((p) => args.categories.includes(p.category))
      .filter((p) => !args.budgetInr || p.priceInr <= args.budgetInr * 1.5)
      .map((p, i) => {
        const brand = brandById(p.brandId)!;
        const owned = wallet.filter((v) => v.brandId === p.brandId)
          .map((v) => ({ v, d: voucherDiscount(v, p.priceInr) }))
          .sort((a, b) => b.d - a.d)[0];
        const unlock = UNLOCK_REWARDS.find((u) => u.buyAtBrandId === p.brandId && p.priceInr >= u.minOrderInr);
        return {
          brand: brand.name,
          product: p.name,
          good_for: p.goodFor,
          price: inr(p.priceInr),
          price_with_your_voucher: owned && owned.d > 0 ? inr(p.priceInr - owned.d) : null,
          your_voucher_used: owned && owned.d > 0 ? `${owned.v.value} (expires ${owned.v.expiresOn})` : null,
          voucher_min_order_gap: owned && owned.d === 0 ? `${inr(owned.v.minOrderInr - p.priceInr)} more needed to use your ${owned.v.brand} voucher` : null,
          arrives_in_days: p.deliveryDays,
          arrives_in_time: daysToDeadline == null ? null : p.deliveryDays <= daysToDeadline,
          why_for_you: this.intel.interestIn(p.brandId).reasons.slice(0, 2),
          also_unlocks: unlock && this.intel.unlockWorthMentioning(unlock.unlocksAtBrandId)
            ? `${unlock.rewardText} (min order ${inr(unlock.rewardMinOrderInr)}, valid ${unlock.rewardValidDays} days). Relevant because ${this.intel.unlockWorthMentioning(unlock.unlocksAtBrandId)}.`
            : null,
          _card: this.card({
            brand, product: p, voucher: owned?.v, discount: owned?.d ?? 0, tool: "find_deals", position: i + 1,
            reason: this.intel.labelForProduct(p.brandId, p.name),
            arrivesInTime: daysToDeadline == null ? null : p.deliveryDays <= daysToDeadline,
            unlocks: unlock && this.intel.unlockWorthMentioning(unlock.unlocksAtBrandId) ? `${unlock.rewardText}` : null,
          }),
        };
      });
    const brandIds = new Set(PRODUCTS.filter((p) => args.categories.includes(p.category)).map((p) => p.brandId));
    return {
      products,
      new_offers_not_yet_collected: NETWORK_OFFERS.filter((o) => brandIds.has(o.brandId)).map((o) => ({
        offer_id: o.offerId, brand: brandById(o.brandId)?.name, value: o.discountType === "PERCENTAGE" ? `${o.value}% off up to ${inr(o.maxRewardInr)}` : `${o.displayValue} off`,
        min_order: inr(o.minOrderInr), valid_till: o.validTill, note: o.note || undefined,
      })),
      upcoming_sales: UPCOMING_SALES.filter((s) => brandIds.has(s.brandId)).map((s) => ({
        brand: brandById(s.brandId)?.name, starts_on: s.startsOn, ends_on: s.endsOn, starts_in_days: daysUntil(`${s.startsOn}T00:00:00+05:30`), what: s.text,
      })),
      recently_bought_in_these_categories: recentInCategories(this.history, args.categories),
      how_a_friend_uses_this: "Lead with advice, not products. Suggest at most two options, and none if buying isn't the right answer. also_unlocks is filled only when Unloq's data shows the person wants something at that brand; mention it with that reason. Don't add items to reach a minimum order unless the person needs them. If they recently bought something similar or a sale starts soon, say wait. Only Unloq network brands are listed; say so if a better option likely exists elsewhere. Product cards with links are shown to the person separately.",
    };
  }

  async bestWayToPay(args: { brand: string; cartTotalInr: number; paymentMethods?: string[] }) {
    const brand = BRANDS.find((b) => b.name.toLowerCase() === args.brand.toLowerCase() || b.id === args.brand.toLowerCase());
    if (!brand) return { error: `${args.brand} is not a brand in the Unloq network.` };
    const wallet = (await this.wallet()).filter((v) => v.brandId === brand.id);
    const bestVoucher = wallet.map((v) => ({ v, d: voucherDiscount(v, args.cartTotalInr) })).sort((a, b) => b.d - a.d)[0];
    const afterVoucher = args.cartTotalInr - (bestVoucher?.d ?? 0);
    const methods = (args.paymentMethods?.length ? args.paymentMethods : ["CREDIT_CARD", "DEBIT_CARD", "UPI"]).map((m) => m.toUpperCase());
    const payOptions = PAYMENT_OFFERS.filter((o) => o.brandIds.includes(brand.id) && o.methods.some((m) => methods.includes(m)))
      .map((o) => {
        const d = afterVoucher >= o.minOrderInr ? Math.min(o.discountType === "PERCENTAGE" ? Math.floor((afterVoucher * o.value) / 100) : o.value, o.maxRewardInr) : 0;
        return { o, d };
      }).sort((a, b) => b.d - a.d);
    const bestPay = payOptions[0];
    const final = afterVoucher - (bestPay?.d ?? 0);
    const unlock = UNLOCK_REWARDS.find((u) => u.buyAtBrandId === brand.id && args.cartTotalInr >= u.minOrderInr);
    const gap = wallet.filter((v) => voucherDiscount(v, args.cartTotalInr) === 0 && v.minOrderInr > args.cartTotalInr)
      .map((v) => `Adding ${inr(v.minOrderInr - args.cartTotalInr)} more would let you use your ${v.value} voucher. Only worth it if you need something else from ${brand.name}.`);
    const link = new URL(bestVoucher?.d ? bestVoucher.v.redeemLink : `https://${brand.websiteDomain}/checkout`);
    if (bestPay?.d) link.searchParams.set("unloq_pay_offer", bestPay.o.offerId);
    return {
      brand: brand.name,
      cart_total: inr(args.cartTotalInr),
      your_voucher: bestVoucher?.d ? `${bestVoucher.v.value}: saves ${inr(bestVoucher.d)}` : "no voucher applies",
      best_payment_method: bestPay?.d ? `${bestPay.o.methods.join("/")} via ${bestPay.o.issuer}: saves ${inr(bestPay.d)}` : "no payment offer applies; pay however you like",
      you_pay: inr(final),
      total_saving: inr(args.cartTotalInr - final),
      also_unlocks: unlock && this.intel.unlockWorthMentioning(unlock.unlocksAtBrandId)
        ? `${unlock.rewardText}. Relevant because ${this.intel.unlockWorthMentioning(unlock.unlocksAtBrandId)}.`
        : null,
      minimum_order_tips: gap,
      checkout_link: trackedLink(link.toString(), { assistant: this.assistant, tool: "best_way_to_pay" }, bestVoucher?.d ? bestVoucher.v.voucherId : null),
      how_a_friend_uses_this: "Give the final price and how to pay, briefly. also_unlocks is filled only when it's relevant to this person. Mention minimum_order_tips only if they need the extra item. Payment happens on the brand's own checkout, where the person approves it.",
    };
  }

  // Unloq's own picks for this person, from first-party data. Not from the chat.
  async recommendForMe(args: { categories?: Category[] }) {
    if (!this.intel.enabled) return { personalised: false, note: "This person hasn't allowed Unloq to personalise using their store activity. Use find_my_vouchers and find_deals instead." };
    const wallet = await this.wallet();
    const ranked = wallet
      .map((v) => ({ v, s: this.intel.scoreVoucher(v, args.categories) }))
      .filter((x) => x.s.reasons.length > 0)
      .sort((a, b) => b.s.score - a.s.score)
      .slice(0, 3);
    const products: any[] = [];
    const picks = ranked.map(({ v, s }) => {
      const cart = this.intel.activity.carts.find((c) => c.brandId === v.brandId);
      const restock = this.intel.restocksDue().find((r) => r.brandId === v.brandId);
      const viewed = this.intel.activity.visits.find((x) => x.brandId === v.brandId)?.viewed[0];
      const name = cart?.product ?? restock?.product ?? viewed;
      const prod = PRODUCTS.find((p) => p.name === name);
      let pick: any = { brand: v.brand, voucher: `${v.value}, min order ${v.minOrderInr ? inr(v.minOrderInr) : "none"}, expires ${v.expiresOn}`, why: s.reasons };
      if (prod) {
        const d = voucherDiscount(v, prod.priceInr);
        pick = { ...pick, product: prod.name, price: inr(prod.priceInr), price_with_your_voucher: d > 0 ? inr(prod.priceInr - d) : null,
          voucher_min_order_gap: d === 0 && v.minOrderInr > prod.priceInr ? `${inr(v.minOrderInr - prod.priceInr)} more needed to use this voucher` : null };
        products.push({ brand: v.brand, product: prod.name, good_for: prod.goodFor, price: inr(prod.priceInr), price_with_your_voucher: pick.price_with_your_voucher,
          your_voucher_used: d > 0 ? `${v.value} (expires ${v.expiresOn})` : null, voucher_min_order_gap: pick.voucher_min_order_gap, arrives_in_days: prod.deliveryDays,
          arrives_in_time: null, why_for_you: s.reasons.slice(0, 1), also_unlocks: null,
          _card: this.card({ brand: brandById(prod.brandId)!, product: prod, voucher: v, discount: d, reason: this.intel.labelForProduct(prod.brandId, prod.name) ?? s.labels[0], tool: "recommend_for_me", position: products.length + 1 }) });
      }
      return pick;
    });
    const restocks = this.intel.restocksDue().map((r) => ({ product: r.product, brand: brandById(r.brandId)?.name, likely_runs_out_in_days: Math.max(r.dueInDays, 0) }));
    return {
      personalised_with: "The person's Unloq vouchers and their activity on Unloq partner stores (visits, carts, orders). Never their chats.",
      top_picks: picks,
      best_pairing: this.intel.bestPairing(),
      better_to_wait: this.intel.waits(),
      restock_soon: restocks,
      products,
      how_a_friend_uses_this: "Share the one or two picks that matter most, in plain words, and say how you know (for example 'it's still in your cart'). Include best_pairing only if it fits. Say wait where better_to_wait applies. Don't list everything.",
    };
  }

  // Demo of the promoter flow: after an order at a brand, issue the unlock reward.
  // In production this is the thank-you page flow plus a reserved partner voucher.
  async recordOrder(args: { brand: string; orderTotalInr: number }) {
    const brand = BRANDS.find((b) => b.name.toLowerCase() === args.brand.toLowerCase() || b.id === args.brand.toLowerCase());
    if (!brand) return { error: `${args.brand} is not a brand in the Unloq network.` };
    const unlock = UNLOCK_REWARDS.find((u) => u.buyAtBrandId === brand.id && args.orderTotalInr >= u.minOrderInr);
    if (!unlock) return { order_recorded: true, reward_unlocked: null };
    const at = brandById(unlock.unlocksAtBrandId)!;
    const expires = new Date(today().getTime() + unlock.rewardValidDays * DAY).toISOString().slice(0, 10);
    const v: WalletVoucher = {
      voucherId: `issued_${unlock.id}_${Date.now()}`, brandId: at.id, brand: at.name, categories: at.categories,
      value: `${inr(unlock.rewardFlatInr)} off`, flatInr: unlock.rewardFlatInr, percent: null, capInr: null,
      minOrderInr: unlock.rewardMinOrderInr, expiresOn: expires, daysLeft: unlock.rewardValidDays,
      collectedAt: brand.name, redeemLink: `https://${at.websiteDomain}/?unloq_voucher=${unlock.id}`,
    };
    this.extraVouchers.push(v);
    this.persist();
    return { order_recorded: true, reward_unlocked: { brand: at.name, value: v.value, min_order: inr(v.minOrderInr), expires_on: expires, now_in_wallet: true } };
  }
}
