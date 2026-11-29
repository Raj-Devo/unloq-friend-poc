// Mock of what Unloq already sees on partner storefronts through the Offer SDK: visits and
// products viewed, cart updates and add-to-cart, voucher
// interactions, and orders from the thank-you flow, linked to the person once they identify.
// Days are relative to DEMO_TODAY.
import type { UserKey } from "./demo-data.ts";

export type Activity = {
  personalisationConsent: boolean;
  visits: { brandId: string; daysAgo: number; viewed: string[]; visitsLast7d: number }[];
  carts: { brandId: string; product: string; priceInr: number; addedDaysAgo: number; status: "abandoned" | "active" }[];
  voucherEvents: { voucherId: string; event: "viewed" | "redeem_clicked"; daysAgo: number }[];
};

export const ACTIVITY: Record<UserKey, Activity> = {
  A: {
    personalisationConsent: true,
    visits: [
      { brandId: "lumen", daysAgo: 2, viewed: ["Heart Halo pendant, 18k gold plated", "Pearl Drop pendant"], visitsLast7d: 2 },
      { brandId: "loomcraft", daysAgo: 1, viewed: ["Linen shirt", "Oxford office shirt"], visitsLast7d: 3 },
      { brandId: "dewdrop", daysAgo: 21, viewed: ["Barrier repair moisturiser"], visitsLast7d: 0 },
    ],
    carts: [
      { brandId: "lumen", product: "Heart Halo pendant, 18k gold plated", priceInr: 2499, addedDaysAgo: 2, status: "abandoned" },
    ],
    voucherEvents: [
      { voucherId: "offer_lum_1000", event: "viewed", daysAgo: 2 },
    ],
  },
  N: { personalisationConsent: true, visits: [], carts: [], voucherEvents: [] },
  B: {
    personalisationConsent: true,
    visits: [
      { brandId: "nesthome", daysAgo: 5, viewed: ["Medium-firm foam mattress, queen"], visitsLast7d: 2 },
      { brandId: "bloompetal", daysAgo: 1, viewed: ["Red roses bouquet with card"], visitsLast7d: 1 },
    ],
    carts: [
      { brandId: "nesthome", product: "Medium-firm foam mattress, queen", priceInr: 12999, addedDaysAgo: 5, status: "abandoned" },
    ],
    voucherEvents: [],
  },
};

// How long a product typically lasts, used to predict restocks from order history.
export const RESTOCK_DAYS: Record<string, number> = {
  "SPF 50 gel sunscreen": 45,
  "Barrier repair moisturiser": 60,
  "10% Niacinamide serum, 30 ml": 45,
  "Gentle gel cleanser": 50,
};
