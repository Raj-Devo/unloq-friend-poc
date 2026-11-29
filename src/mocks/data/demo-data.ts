// Demo data for the POC. All brands, people and offers are fictional. The wallet follows the
// shape of a vouchers-issued-to-a-person response, so a real wallet service can replace it.

export const DEMO_TODAY = process.env.UNLOQ_POC_TODAY ?? "2026-11-29";

export const CATEGORIES = [
  "jewellery",
  "skincare",
  "apparel",
  "footwear",
  "outdoor_gear",
  "home",
  "flowers_and_gifts",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Brand = {
  id: string;
  name: string;
  websiteDomain: string;
  categories: Category[];
  about: string;
};

export const BRANDS: Brand[] = [
  { id: "lumen", name: "Lumen Jewels", websiteDomain: "lumenjewels.example", categories: ["jewellery", "flowers_and_gifts"], about: "Demi-fine jewellery, waterproof and tarnish-free." },
  { id: "dewdrop", name: "Dewdrop Skin", websiteDomain: "dewdropskin.example", categories: ["skincare"], about: "Simple, ingredient-led skincare." },
  { id: "loomcraft", name: "Loomcraft", websiteDomain: "loomcraft.example", categories: ["apparel"], about: "Office and casual shirts in cotton and linen." },
  { id: "trailhead", name: "Trailhead Gear", websiteDomain: "trailheadgear.example", categories: ["outdoor_gear", "footwear"], about: "Trekking shoes, jackets and packs." },
  { id: "nesthome", name: "NestHome", websiteDomain: "nesthome.example", categories: ["home"], about: "Mattresses, bedding and home basics." },
  { id: "bloompetal", name: "Bloom & Petal", websiteDomain: "bloompetal.example", categories: ["flowers_and_gifts"], about: "Same-day flowers and cakes in major Indian cities." },
];

export type Product = {
  brandId: string;
  name: string;
  priceInr: number;
  category: Category;
  goodFor: string;
  deliveryDays: number;
};

export const PRODUCTS: Product[] = [
  { brandId: "lumen", name: "Heart Halo pendant, 18k gold plated", priceInr: 2499, category: "jewellery", goodFor: "anniversary or apology gift, everyday wear", deliveryDays: 3 },
  { brandId: "lumen", name: "Pearl Drop pendant", priceInr: 2899, category: "jewellery", goodFor: "classic gift", deliveryDays: 3 },
  { brandId: "lumen", name: "Minimal hoop earrings", priceInr: 1799, category: "jewellery", goodFor: "small gift", deliveryDays: 2 },
  { brandId: "dewdrop", name: "10% Niacinamide serum, 30 ml", priceInr: 649, category: "skincare", goodFor: "oily skin, breakouts, large pores", deliveryDays: 2 },
  { brandId: "dewdrop", name: "Gentle gel cleanser", priceInr: 399, category: "skincare", goodFor: "all skin types, breakouts", deliveryDays: 2 },
  { brandId: "dewdrop", name: "Barrier repair moisturiser", priceInr: 499, category: "skincare", goodFor: "dry or irritated skin, winter", deliveryDays: 2 },
  { brandId: "dewdrop", name: "SPF 50 gel sunscreen", priceInr: 549, category: "skincare", goodFor: "daily sun protection, oily skin", deliveryDays: 2 },
  { brandId: "loomcraft", name: "Oxford office shirt", priceInr: 1499, category: "apparel", goodFor: "office wear", deliveryDays: 4 },
  { brandId: "loomcraft", name: "Linen shirt", priceInr: 1799, category: "apparel", goodFor: "smart casual", deliveryDays: 4 },
  { brandId: "trailhead", name: "Trail 2 trekking shoes", priceInr: 4999, category: "footwear", goodFor: "first treks, rocky trails", deliveryDays: 5 },
  { brandId: "trailhead", name: "Packable rain jacket", priceInr: 2999, category: "outdoor_gear", goodFor: "high-altitude treks, rain", deliveryDays: 5 },
  { brandId: "nesthome", name: "Medium-firm foam mattress, queen", priceInr: 12999, category: "home", goodFor: "new flat setup", deliveryDays: 6 },
  { brandId: "nesthome", name: "Cotton bedsheet set", priceInr: 1299, category: "home", goodFor: "new flat setup", deliveryDays: 3 },
  { brandId: "bloompetal", name: "Red roses bouquet with card", priceInr: 1199, category: "flowers_and_gifts", goodFor: "apology, anniversary, same-day", deliveryDays: 0 },
];

function partner(brandId: string) {
  const b = BRANDS.find((x) => x.id === brandId)!;
  return {
    name: b.name,
    logo: "",
    about: b.about,
    tags: b.categories,
    bannerImage: "",
    merchantCategory: b.categories[0],
    postOrderMerchantVisibilityMetadata: null,
    websiteDomain: b.websiteDomain,
  };
}

// Wallet response shape. Codes and pins are placeholders and the
// connector never returns them to the assistant.
const WALLET_A = {
  status: { code: 0, short_message: "OK", debug_message: "" },
  giftVoucherDetails: [
    {
      code: "LUMDEMO1000XXXX",
      pin: "",
      giftVoucherType: "GIFT_VOUCHER_TYPE_ORDER_DISCOUNT",
      giftVoucherReward: {
        giftVoucherOrderDiscountReward: {
          discountType: "DISCOUNT_TYPE_FLAT",
          flatDiscountMetadata: { flatDiscount: 1000, minOrderValue: 1999 },
          percentageDiscountMetadata: null,
        },
        giftVoucherProductDiscountReward: null,
        giftVoucherBxgyDiscountReward: null,
        combineWithOrderDiscount: true,
        combineWithProductDiscount: false,
        combineWithShippingDiscount: true,
      },
      giftVoucherStatus: "GIFT_VOUCHER_STATUS_ISSUED",
      issuedConstructOfferDetails: { offerId: "offer_lum_1000", tnc: "Valid on orders above ₹1,999." },
      giftVoucherApplicableTill: "2026-12-06T23:59:59+05:30",
      giftVoucherIssuedAt: "2026-11-02T18:20:00+05:30",
      giftVoucherPartnerDetails: partner("lumen"),
      giftVoucherDistributorDetails: partner("dewdrop"),
      issuedConstructClaimDetails: { claimUrl: "https://lumenjewels.example/?unloq_voucher=offer_lum_1000", claimInstructions: "Applied automatically from the link." },
    },
    {
      code: "TRLDEMO500XXXX",
      pin: "",
      giftVoucherType: "GIFT_VOUCHER_TYPE_ORDER_DISCOUNT",
      giftVoucherReward: {
        giftVoucherOrderDiscountReward: {
          discountType: "DISCOUNT_TYPE_FLAT",
          flatDiscountMetadata: { flatDiscount: 500, minOrderValue: 2500 },
          percentageDiscountMetadata: null,
        },
        giftVoucherProductDiscountReward: null,
        giftVoucherBxgyDiscountReward: null,
        combineWithOrderDiscount: true,
        combineWithProductDiscount: false,
        combineWithShippingDiscount: true,
      },
      giftVoucherStatus: "GIFT_VOUCHER_STATUS_ISSUED",
      issuedConstructOfferDetails: { offerId: "offer_trl_500", tnc: "Valid on orders above ₹2,500." },
      giftVoucherApplicableTill: "2027-01-15T23:59:59+05:30",
      giftVoucherIssuedAt: "2026-10-20T11:00:00+05:30",
      giftVoucherPartnerDetails: partner("trailhead"),
      giftVoucherDistributorDetails: partner("loomcraft"),
      issuedConstructClaimDetails: { claimUrl: "https://trailheadgear.example/?unloq_voucher=offer_trl_500", claimInstructions: "Applied automatically from the link." },
    },
    {
      code: "NSTDEMO750XXXX",
      pin: "",
      giftVoucherType: "GIFT_VOUCHER_TYPE_ORDER_DISCOUNT",
      giftVoucherReward: {
        giftVoucherOrderDiscountReward: {
          discountType: "DISCOUNT_TYPE_FLAT",
          flatDiscountMetadata: { flatDiscount: 750, minOrderValue: 3999 },
          percentageDiscountMetadata: null,
        },
        giftVoucherProductDiscountReward: null,
        giftVoucherBxgyDiscountReward: null,
        combineWithOrderDiscount: true,
        combineWithProductDiscount: false,
        combineWithShippingDiscount: true,
      },
      giftVoucherStatus: "GIFT_VOUCHER_STATUS_REDEEMED",
      issuedConstructOfferDetails: { offerId: "offer_nst_750", tnc: "Valid on orders above ₹3,999." },
      giftVoucherApplicableTill: "2026-12-31T23:59:59+05:30",
      giftVoucherIssuedAt: "2026-09-01T10:00:00+05:30",
      giftVoucherPartnerDetails: partner("nesthome"),
      giftVoucherDistributorDetails: partner("lumen"),
      issuedConstructClaimDetails: { claimUrl: "https://nesthome.example/", claimInstructions: "" },
    },
  ],
  instantDiscountVoucherDetails: [
    {
      instantDiscountVoucherReward: {
        discountType: "DISCOUNT_TYPE_PERCENTAGE",
        percentage: 15,
        flatDiscount: null,
        maxDiscountPerRedemption: 300,
        minOrderValue: 799,
      },
      instantDiscountVoucherStatus: "INSTANT_DISCOUNT_VOUCHER_STATUS_ISSUED",
      issuedConstructOfferDetails: { offerId: "offer_dew_15", tnc: "15% off up to ₹300 on orders above ₹799." },
      instantDiscountVoucherApplicableTill: "2026-12-20T23:59:59+05:30",
      instantDiscountVoucherIssuedAt: "2026-11-10T09:00:00+05:30",
      instantDiscountVoucherPartnerDetails: partner("dewdrop"),
      issuedConstructClaimDetails: { claimUrl: "https://dewdropskin.example/?unloq_voucher=offer_dew_15", claimInstructions: "Applied automatically from the link." },
    },
  ],
  actions: [],
};

// Offers live in the network that the person has not collected yet
// (what fetch-constructs returns, reduced to the fields the friend needs).
export const NETWORK_OFFERS = [
  { offerId: "net_loom_20", brandId: "loomcraft", displayValue: "20%", discountType: "PERCENTAGE", value: 20, maxRewardInr: 600, minOrderInr: 1499, applicableMethods: [] as string[], validTill: "2026-12-31", note: "First order at Loomcraft." },
  { offerId: "net_bloom_150", brandId: "bloompetal", displayValue: "₹150", discountType: "FLAT", value: 150, maxRewardInr: 150, minOrderInr: 999, applicableMethods: [], validTill: "2026-12-15", note: "" },
  { offerId: "net_nest_1000", brandId: "nesthome", displayValue: "₹1,000", discountType: "FLAT", value: 1000, maxRewardInr: 1000, minOrderInr: 9999, applicableMethods: [], validTill: "2027-01-31", note: "" },
];

// Payment-method offers funded by banks (fetch-constructs constraints.applicable_methods).
export const PAYMENT_OFFERS = [
  { offerId: "bank_axis_cc_10", funder: "Axis Bank", brandIds: ["lumen", "dewdrop", "trailhead"], methods: ["CREDIT_CARD"], issuer: "Axis Bank", discountType: "PERCENTAGE", value: 10, maxRewardInr: 150, minOrderInr: 1000 },
  { offerId: "upi_any_50", funder: "Unloq UPI partner", brandIds: ["loomcraft", "bloompetal", "dewdrop"], methods: ["UPI"], issuer: "any UPI app", discountType: "FLAT", value: 50, maxRewardInr: 50, minOrderInr: 499 },
];

// Promoter rewards: buy at one brand, unlock a voucher at another. This needs a wallet
// capability that does not exist today (reserving a partner voucher before the order).
export const UNLOCK_REWARDS = [
  { id: "unlock_dew_loom", buyAtBrandId: "dewdrop", minOrderInr: 599, unlocksAtBrandId: "loomcraft", rewardText: "₹500 off shirts at Loomcraft", rewardFlatInr: 500, rewardMinOrderInr: 1499, rewardValidDays: 30 },
  { id: "unlock_lum_bloom", buyAtBrandId: "lumen", minOrderInr: 1999, unlocksAtBrandId: "bloompetal", rewardText: "₹300 off flowers at Bloom & Petal", rewardFlatInr: 300, rewardMinOrderInr: 999, rewardValidDays: 14 },
  { id: "unlock_trl_dew", buyAtBrandId: "trailhead", minOrderInr: 2500, unlocksAtBrandId: "dewdrop", rewardText: "₹200 off sunscreen at Dewdrop Skin", rewardFlatInr: 200, rewardMinOrderInr: 499, rewardValidDays: 30 },
];

// Sales brands have scheduled. Knowing these lets the friend say "wait".
export const UPCOMING_SALES = [
  { brandId: "loomcraft", startsOn: "2026-12-04", endsOn: "2026-12-08", text: "30% off all shirts" },
  { brandId: "nesthome", startsOn: "2026-12-12", endsOn: "2026-12-15", text: "Year-end sale, up to 40% off mattresses" },
];

// Orders the person placed at network brands (Unloq sees these through the thank-you flow).
const HISTORY_A = [
  { brandId: "dewdrop", product: "Barrier repair moisturiser", category: "skincare" as Category, orderedOn: "2026-11-08", amountInr: 499 },
  { brandId: "dewdrop", product: "SPF 50 gel sunscreen", category: "skincare" as Category, orderedOn: "2026-10-18", amountInr: 549 },
  { brandId: "loomcraft", product: "Oxford office shirt", category: "apparel" as Category, orderedOn: "2026-07-02", amountInr: 1499 },
];

function giftVoucher(o: { brandId: string; offerId: string; flat: number; minOrder: number; expires: string; issued: string; collectedFrom: string; status?: string }) {
  return {
    code: `DEMO${o.offerId.toUpperCase()}XXXX`,
    pin: "",
    giftVoucherType: "GIFT_VOUCHER_TYPE_ORDER_DISCOUNT",
    giftVoucherReward: {
      giftVoucherOrderDiscountReward: { discountType: "DISCOUNT_TYPE_FLAT", flatDiscountMetadata: { flatDiscount: o.flat, minOrderValue: o.minOrder }, percentageDiscountMetadata: null },
      giftVoucherProductDiscountReward: null, giftVoucherBxgyDiscountReward: null,
      combineWithOrderDiscount: true, combineWithProductDiscount: false, combineWithShippingDiscount: true,
    },
    giftVoucherStatus: o.status ?? "GIFT_VOUCHER_STATUS_ISSUED",
    issuedConstructOfferDetails: { offerId: o.offerId, tnc: `Valid on orders above ₹${o.minOrder.toLocaleString("en-IN")}.` },
    giftVoucherApplicableTill: `${o.expires}T23:59:59+05:30`,
    giftVoucherIssuedAt: `${o.issued}T10:00:00+05:30`,
    giftVoucherPartnerDetails: partner(o.brandId),
    giftVoucherDistributorDetails: partner(o.collectedFrom),
    issuedConstructClaimDetails: { claimUrl: `https://${BRANDS.find((b) => b.id === o.brandId)!.websiteDomain}/?unloq_voucher=${o.offerId}`, claimInstructions: "Applied automatically from the link." },
  };
}

// A second demo person with a different wallet, to show that each signed-in person sees only their own.
const WALLET_B = {
  status: { code: 0, short_message: "OK", debug_message: "" },
  giftVoucherDetails: [
    giftVoucher({ brandId: "loomcraft", offerId: "offer_loom_400", flat: 400, minOrder: 1499, expires: "2026-12-10", issued: "2026-11-15", collectedFrom: "lumen" }),
    giftVoucher({ brandId: "bloompetal", offerId: "offer_bloom_200", flat: 200, minOrder: 999, expires: "2026-12-03", issued: "2026-11-20", collectedFrom: "lumen" }),
    giftVoucher({ brandId: "nesthome", offerId: "offer_nest_750b", flat: 750, minOrder: 3999, expires: "2027-01-20", issued: "2026-11-01", collectedFrom: "trailhead" }),
  ],
  instantDiscountVoucherDetails: [],
  actions: [],
};
const HISTORY_B = [
  { brandId: "lumen", product: "Minimal hoop earrings", category: "jewellery" as Category, orderedOn: "2026-11-20", amountInr: 1799 },
];

// Demo sign-in: phone numbers that can log in, with a fixed demo OTP. Not real people.
export const DEMO_USERS: Record<string, { userKey: "A" | "B"; label: string }> = {
  "9000000001": { userKey: "A", label: "Demo person A" },
  "9000000002": { userKey: "B", label: "Demo person B" },
  "8905464493": { userKey: "A", label: "Piyush (demo person A data)" },
};
// Extra numbers that get person A's demo data, e.g. UNLOQ_EXTRA_DEMO_PHONES=8905464493 (kept out of the repo).
for (const phone of (process.env.UNLOQ_EXTRA_DEMO_PHONES ?? "").split(",").map((p) => p.trim()).filter(Boolean)) {
  DEMO_USERS[phone] = { userKey: "A", label: "Demo person A" };
}
// Any other phone signs in fine (authentication) but has no vouchers or activity (authorisation).
export const DEMO_WALLETS = { A: WALLET_A, B: WALLET_B, N: {} };
export const PURCHASE_HISTORIES = { A: HISTORY_A, B: HISTORY_B, N: [] as typeof HISTORY_A };
export type UserKey = keyof typeof DEMO_WALLETS;
