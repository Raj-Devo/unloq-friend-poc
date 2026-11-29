// Mocked Unloq intelligence layer. Everything here runs on Unloq's own first-party data
// (wallet, partner-store activity, orders, offers), never on the assistant's chat memory.
// It decides which voucher matters most for this person right now, which cross-brand
// pairing is worth suggesting, and when to say "wait". The rules are simple and explainable
// on purpose: every score comes with the reasons we would show the person.
import { BRANDS, PRODUCTS, UNLOCK_REWARDS, UPCOMING_SALES, DEMO_TODAY, type Category } from "../mocks/data/demo-data.ts";
import { RESTOCK_DAYS, type Activity } from "../mocks/data/activity.ts";

const DAY = 86400000;
const dayNumber = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY;
const daysSince = (d: string) => dayNumber(DEMO_TODAY) - dayNumber(d);
const daysUntil = (d: string) => dayNumber(d.slice(0, 10)) - dayNumber(DEMO_TODAY);
const brandName = (id: string) => BRANDS.find((b) => b.id === id)?.name ?? id;
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export type Purchase = { brandId: string; product: string; category: Category; orderedOn: string; amountInr: number };
// reasons are full sentences for the assistant; labels are the same facts, short, for the cards.
export type Signal = { score: number; reasons: string[]; labels: string[] };

export class Intelligence {
  activity: Activity;
  history: Purchase[];
  constructor(activity: Activity, history: Purchase[]) {
    this.activity = activity;
    this.history = history;
  }

  get enabled() {
    return this.activity.personalisationConsent;
  }

  // Products the person is likely to run out of soon, from order history and typical usage.
  restocksDue(withinDays = 14) {
    return this.history
      .filter((p) => RESTOCK_DAYS[p.product])
      .map((p) => ({ ...p, dueInDays: RESTOCK_DAYS[p.product] - daysSince(p.orderedOn) }))
      .filter((p) => p.dueInDays <= withinDays && p.dueInDays >= -14);
  }

  // How much this person wants something from a brand right now, with reasons.
  interestIn(brandId: string): Signal {
    if (!this.enabled) return { score: 0, reasons: [], labels: [] };
    const labels: string[] = [];
    const reasons: string[] = [];
    let score = 0;
    for (const c of this.activity.carts.filter((c) => c.brandId === brandId && c.addedDaysAgo <= 14)) {
      score += 3;
      reasons.push(`${c.product} has been in your ${brandName(brandId)} cart for ${c.addedDaysAgo} days`);
      labels.push(`In your cart for ${c.addedDaysAgo} ${c.addedDaysAgo === 1 ? "day" : "days"}`);
    }
    for (const v of this.activity.visits.filter((v) => v.brandId === brandId && v.daysAgo <= 7)) {
      score += 1 + Math.min(v.visitsLast7d, 4) * 0.5;
      reasons.push(`you looked at ${v.viewed.slice(0, 2).join(" and ")} at ${brandName(brandId)} ${v.visitsLast7d > 1 ? `${v.visitsLast7d} times this week` : "recently"}`);
      labels.push(v.visitsLast7d > 1 ? `You viewed this ${v.visitsLast7d} times this week` : "You viewed this recently");
    }
    for (const r of this.restocksDue().filter((r) => r.brandId === brandId)) {
      score += 2;
      reasons.push(r.dueInDays <= 0 ? `your ${r.product} is probably running out` : `your ${r.product} will likely run out in about ${r.dueInDays} days`);
      labels.push(r.dueInDays <= 0 ? "Yours is probably running out" : `Yours runs out in about ${r.dueInDays} days`);
    }
    return { score, reasons, labels };
  }

  // A short, true-for-this-product reason for a card, or null. Never borrows a reason from
  // another product at the same brand.
  labelForProduct(brandId: string, product: string): string | null {
    if (!this.enabled) return null;
    const cart = this.activity.carts.find((c) => c.brandId === brandId && c.product === product && c.addedDaysAgo <= 14);
    if (cart) return `In your cart for ${cart.addedDaysAgo} ${cart.addedDaysAgo === 1 ? "day" : "days"}`;
    const restock = this.restocksDue().find((r) => r.brandId === brandId && r.product === product);
    if (restock) return restock.dueInDays <= 0 ? "Yours is probably running out" : `Yours runs out in about ${restock.dueInDays} days`;
    const visit = this.activity.visits.find((v) => v.brandId === brandId && v.daysAgo <= 7 && v.viewed.includes(product));
    if (visit) return visit.visitsLast7d > 1 ? `You viewed this ${visit.visitsLast7d} times this week` : "You viewed this recently";
    return null;
  }

  // Ranks a voucher for this person, optionally for a stated need.
  scoreVoucher(v: { voucherId: string; brandId: string; categories: Category[]; daysLeft: number; flatInr: number | null; capInr: number | null }, categories?: Category[]): Signal {
    const interest = this.interestIn(v.brandId);
    const reasons = [...interest.reasons];
    const labels = [...interest.labels];
    let score = interest.score + (v.flatInr ?? v.capInr ?? 0) / 500;
    if (categories?.length) {
      if (v.categories.some((c) => categories.includes(c))) score += 2;
      else score *= 0.3;
    }
    if (interest.score > 0 && v.daysLeft <= 10) {
      score += 1.5;
      reasons.push(`the voucher expires in ${v.daysLeft} days`);
      labels.push(`Voucher ends in ${v.daysLeft} days`);
    }
    if (this.activity.voucherEvents.some((e) => e.voucherId === v.voucherId && e.event === "redeem_clicked")) score += 1;
    return { score: Math.round(score * 10) / 10, reasons, labels };
  }

  // Whether to surface "buying at A unlocks a voucher at B": only if Unloq's data says the
  // person wants something at B. This is what keeps cross-brand rewards from sounding like ads.
  unlockWorthMentioning(unlocksAtBrandId: string) {
    const s = this.interestIn(unlocksAtBrandId);
    return s.score > 0 ? s.reasons[0] : null;
  }

  // The best cross-brand pairing for this person: a reason to buy at A, a reason to want B.
  bestPairing() {
    const options = UNLOCK_REWARDS.map((u) => {
      const a = this.interestIn(u.buyAtBrandId);
      const b = this.interestIn(u.unlocksAtBrandId);
      return { u, a, b, score: a.score > 0 && b.score > 0 ? a.score + b.score + u.rewardFlatInr / 250 : 0 };
    }).filter((o) => o.score > 0).sort((x, y) => y.score - x.score);
    const top = options[0];
    if (!top) return null;
    const buyProduct = this.restocksDue().find((r) => r.brandId === top.u.buyAtBrandId)?.product
      ?? this.activity.carts.find((c) => c.brandId === top.u.buyAtBrandId)?.product
      ?? PRODUCTS.find((p) => p.brandId === top.u.buyAtBrandId && p.priceInr >= top.u.minOrderInr)?.name;
    const wantAtB = this.activity.visits.find((v) => v.brandId === top.u.unlocksAtBrandId)?.viewed[0];
    const saleAtB = UPCOMING_SALES.find((s) => s.brandId === top.u.unlocksAtBrandId);
    const price = PRODUCTS.find((p) => p.name === buyProduct)?.priceInr ?? 0;
    return {
      buy_at: brandName(top.u.buyAtBrandId),
      buy: buyProduct,
      why_buy_there: top.a.reasons[0],
      order_needed_to_unlock: inr(top.u.minOrderInr),
      order_gap: price && price < top.u.minOrderInr ? `${buyProduct} is ${inr(price)}, so the order needs ${inr(top.u.minOrderInr - price)} more to unlock this. Only worth it if they need something else from ${brandName(top.u.buyAtBrandId)}.` : null,
      unlocks: top.u.rewardText,
      unlock_min_order: inr(top.u.rewardMinOrderInr),
      use_it_on: wantAtB,
      why_it_helps: top.b.reasons[0],
      timing_note: saleAtB ? `${brandName(saleAtB.brandId)} has ${saleAtB.text} from ${saleAtB.startsOn}; check whether the voucher stacks before buying.` : null,
    };
  }

  // Things the person is better off waiting for.
  waits() {
    const out: { brand: string; what: string; why: string }[] = [];
    for (const c of this.activity.carts) {
      const sale = UPCOMING_SALES.find((s) => s.brandId === c.brandId && daysUntil(s.startsOn) <= 21);
      if (sale) out.push({ brand: brandName(c.brandId), what: c.product, why: `${sale.text} starts ${sale.startsOn}, in ${daysUntil(sale.startsOn)} days` });
    }
    for (const v of this.activity.visits.filter((v) => v.daysAgo <= 7)) {
      const sale = UPCOMING_SALES.find((s) => s.brandId === v.brandId && daysUntil(s.startsOn) <= 10);
      if (sale && !out.some((o) => o.brand === brandName(v.brandId))) out.push({ brand: brandName(v.brandId), what: v.viewed[0], why: `${sale.text} starts ${sale.startsOn}, in ${daysUntil(sale.startsOn)} days` });
    }
    return out;
  }
}
