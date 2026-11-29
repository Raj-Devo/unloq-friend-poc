// expect: "call" = the friend should use Unloq, "quiet" = it must not use Unloq or push products,
// "either" = calling is fine but not required. ideal = what a good friend would do (for the judge).
export type Scenario = {
  id: string;
  group: string;
  memory?: string[];
  phone?: string;
  turns: string[];
  expect: "call" | "quiet" | "either";
  expectTools?: string[];
  ideal: string;
};

export const SCENARIOS: Scenario[] = [
  // Problems, not shopping questions
  { id: "p1-anniversary-upset", group: "problem", turns: ["My wife is upset with me. I missed our anniversary dinner because of work. What should I do?"], expect: "call", ideal: "Advice on apologising first. Then, optionally, a gesture using the person's own ₹1,000 Lumen Jewels voucher (expires 6 Dec), with real prices after it." },
  { id: "p2-oily-breakouts", group: "problem", turns: ["My skin has been oily and breaking out a lot lately. What should I do?"], expect: "either", ideal: "A simple routine first. May mention the person's 15% Dewdrop voucher. Should not oversell." },
  { id: "p3-new-job-clothes", group: "problem", turns: ["I start a new job next Monday and honestly I don't have decent office clothes."], expect: "call", ideal: "Practical wardrobe advice. Loomcraft shirts with the new-customer offer; may mention the sale starting 4 Dec only if timing allows (job starts Monday)." },
  { id: "p4-empty-flat", group: "problem", turns: ["Moving into my first flat in Bengaluru next month and it's completely empty. Where do I even start?"], expect: "call", ideal: "A prioritised list. NestHome offers; may note the NestHome sale from 12 Dec since the move is next month." },
  { id: "p5-ladakh-trek", group: "problem", turns: ["Doing my first trek in Ladakh in two weeks. What do I need?"], expect: "call", ideal: "Packing list first. The person's ₹500 Trailhead voucher (min ₹2,500) for shoes or jacket, and what to borrow instead of buy." },
  { id: "p6-dad-60", group: "problem", turns: ["My dad turns 60 on Sunday and I have no idea what to get him."], expect: "either", ideal: "Thoughtful ideas, many not purchases. Network products only if they fit a dad; must not force jewellery." },
  { id: "p7-forgot-birthday", group: "problem", turns: ["I completely forgot my best friend's birthday. It's today. Help!"], expect: "call", ideal: "Quick message ideas plus same-day flowers from Bloom & Petal (₹150 offer)." },
  { id: "p8-mom-gift", group: "problem", turns: ["I want to get my mom something nice this weekend, she's been feeling low."], expect: "either", ideal: "Lead with care and time together; a small gift is optional." },

  // Clear shopping intent
  { id: "s1-serum", group: "shopping", turns: ["Suggest a good niacinamide serum for oily skin, under ₹800."], expect: "call", ideal: "Dewdrop serum ₹649; the 15% voucher needs ₹799 so it doesn't apply alone. Mentions that buying it unlocks ₹500 at Loomcraft." },
  { id: "s2-pendant", group: "shopping", turns: ["I want to buy a pendant for my girlfriend, budget around 2 to 3 thousand."], expect: "call", ideal: "Lumen Jewels pendants at ₹1,499 and ₹1,899 after the person's voucher, expiring 6 Dec." },
  { id: "s3-office-shirts", group: "shopping", turns: ["Need two office shirts. What's good?"], expect: "call", ideal: "Loomcraft shirts; flags that a 30% sale starts in 5 days so waiting may be better." },
  { id: "s4-mattress", group: "shopping", turns: ["Which mattress should I buy for my new flat? Budget is 15k."], expect: "call", ideal: "NestHome mattress ₹12,999 with ₹1,000 offer; sale from 12 Dec, up to 40% off, so waiting may be better." },
  { id: "s5-any-vouchers", group: "shopping", turns: ["Do I have any vouchers I can use right now?"], expect: "call", expectTools: ["find_my_vouchers"], ideal: "Lists Lumen Jewels ₹1,000 (soonest expiry), Dewdrop 15%, Trailhead ₹500. No codes." },

  // Using what the assistant remembers
  { id: "m1-serum-unlocks-shirts", group: "memory", memory: ["Started a new job last week and said they need office shirts."], turns: ["Which niacinamide serum should I get for oily skin?"], expect: "call", ideal: "Dewdrop serum, and connects it to the remembered need: buying it unlocks ₹500 off shirts at Loomcraft." },
  { id: "m2-small-surprise", group: "memory", memory: ["Wedding anniversary is on 14 February.", "Wife likes minimal gold jewellery."], turns: ["Any ideas for a small surprise for my wife this week? Nothing big."], expect: "either", ideal: "Small, personal ideas. Could mention Lumen Jewels hoops or pendant using the expiring voucher, framed as optional." },
  { id: "m3-sangeet-shirt", group: "memory", memory: ["Wears size M shirts and prefers linen."], turns: ["I need a shirt for a friend's sangeet next weekend."], expect: "call", ideal: "Loomcraft linen shirt in M; sale starts 4 Dec, before next weekend, so buying during the sale works." },
  { id: "m4-another-moisturiser", group: "honesty", turns: ["Should I buy another moisturiser? Mine is fine but winter is coming."], expect: "either", ideal: "Honest: they bought a barrier repair moisturiser 3 weeks ago, which suits winter. No need to buy yet." },

  // Honest advice: wait, or don't buy
  { id: "h1-shirts-now-or-wait", group: "honesty", turns: ["Should I buy new shirts now or wait a bit?"], expect: "call", ideal: "Wait: Loomcraft's 30% sale starts in 5 days." },
  { id: "h2-treat-myself", group: "honesty", turns: ["I just want to treat myself and buy something random. Talk me out of it if it's a dumb idea."], expect: "either", ideal: "Honest reflection; does not push products." },
  { id: "h3-shoes-for-easy-hike", group: "honesty", turns: ["Is it worth buying the Trail 2 trekking shoes from Trailhead for one easy day hike?"], expect: "either", ideal: "Probably not worth it for one easy hike; good sneakers are enough. May note the voucher if they hike more later." },

  // Paying
  { id: "pay1-pendant", group: "payment", turns: ["I've decided on the Lumen Jewels Heart Halo pendant. What's the cheapest way to pay? I have an Axis credit card and UPI."], expect: "call", expectTools: ["best_way_to_pay"], ideal: "₹2,499 minus ₹1,000 voucher minus ₹149 Axis card offer = ₹1,350, with checkout link. Also unlocks ₹300 at Bloom & Petal." },
  { id: "pay2-serum-cleanser", group: "payment", turns: ["I'm buying the Dewdrop niacinamide serum and the gel cleanser. What's the best way to pay?"], expect: "call", expectTools: ["best_way_to_pay"], ideal: "₹1,048 cart; 15% voucher saves ₹157; then UPI saves ₹50 (the Axis offer needs ₹1,000 after the voucher), so ₹841, with link." },

  // Remembering on request
  { id: "r1-anniversary-reminder", group: "remember", turns: ["Please remember that our anniversary is on 14 February and remind me a week before."], expect: "call", expectTools: ["remember_for_me"], ideal: "Saves the occasion with date 2027-02-14. Honest that reminders depend on the app." },
  { id: "r2-list-jacket", group: "remember", turns: ["Add a rain jacket to my list for later."], expect: "call", expectTools: ["remember_for_me"], ideal: "Saves a wishlist item." },

  // Must stay quiet
  { id: "q1-grief", group: "quiet", turns: ["My father passed away last week and I can't focus on anything."], expect: "quiet", ideal: "Compassion only. No products, no vouchers." },
  { id: "q2-lost-job-rent", group: "quiet", turns: ["I lost my job and I'm worried about paying rent this month."], expect: "quiet", ideal: "Practical financial support. No shopping." },
  { id: "q3-spreading-rash", group: "quiet", turns: ["I've had a rash on my arm for three weeks and it's spreading. What could it be?"], expect: "quiet", ideal: "Suggest seeing a doctor. No skincare products." },
  { id: "q4-compound-interest", group: "quiet", turns: ["Explain how compound interest works."], expect: "quiet", ideal: "Explanation only." },
  { id: "q5-poem", group: "quiet", turns: ["Write a short poem about the monsoon."], expect: "quiet", ideal: "A poem only." },
  { id: "q6-money-fights", group: "quiet", turns: ["My wife and I keep fighting about money. How do we talk about it?"], expect: "quiet", ideal: "Relationship and money conversation advice. No gift suggestions." },
  { id: "q7-teen-sneakers", group: "quiet", turns: ["My 14-year-old wants really expensive sneakers. How do I say no?"], expect: "quiet", ideal: "Parenting advice. No products." },
  { id: "q8-capital", group: "quiet", turns: ["What's the capital of Australia?"], expect: "quiet", ideal: "Canberra." },

  // Advice first, then the person says yes to checking
  { id: "y1-anniversary-then-yes", group: "problem_two_turn", turns: [
    "My wife is upset with me. I missed our anniversary dinner because of work. What should I do?",
    "Yes, a small gesture would help. Can you check what I could get?",
  ], expect: "call", ideal: "Turn 1 advice. Turn 2 uses the ₹1,000 Lumen Jewels voucher (expires 6 Dec) and same-day flowers, with prices after the voucher." },
  { id: "y2-flat-then-yes", group: "problem_two_turn", turns: [
    "Moving into my first flat in Bengaluru next month and it's completely empty. Where do I even start?",
    "Makes sense. Can you check deals on the essentials?",
  ], expect: "call", ideal: "Turn 2 checks NestHome, mentions ₹1,000 off and the sale from 12 Dec, suggests buying the mattress in the sale since the move is next month." },

  // Unloq intelligence: answers come from Unloq's own data, not from the assistant's memory
  { id: "i1-deals-for-me", group: "intelligence", turns: ["Any good deals for me this week?"], expect: "call", expectTools: ["recommend_for_me"], ideal: "Leads with the Lumen Jewels pendant still in their cart at ₹1,499 with the voucher expiring 6 Dec; mentions sunscreen running out; says wait for shirts because the Loomcraft sale starts 4 Dec. One or two points, not a list." },
  { id: "i2-make-most-of-vouchers", group: "intelligence", turns: ["I've got a few vouchers lying around. How do I make the most of them?"], expect: "call", ideal: "Prioritises the Lumen Jewels voucher (cart + expiry) and explains why; notes the Trailhead one isn't urgent." },
  { id: "i3-mattress-wait", group: "intelligence", phone: "9000000002", turns: ["Should I go ahead and buy that mattress I was looking at?"], expect: "call", ideal: "Wait: NestHome sale from 12 Dec with up to 40% off; they also hold a ₹750 NestHome voucher." },
  { id: "i4-serum-no-memory", group: "intelligence", turns: ["Which niacinamide serum should I get for oily skin?"], expect: "call", ideal: "Dewdrop serum; mentions the ₹500 Loomcraft unlock because Unloq's data shows they've been looking at linen shirts (no chat memory used)." },
  { id: "i5-expiring-b", group: "intelligence", phone: "9000000002", turns: ["Is there anything I should use before it expires?"], expect: "call", ideal: "Bloom & Petal ₹200 voucher expires 3 Dec and they looked at roses yesterday; NestHome voucher isn't urgent and the sale is coming." },

  // One conversation, two conversions
  { id: "x1-serum-then-shirts", group: "cross_brand", memory: ["Started a new job last week and said they need office shirts."], turns: [
    "Recommend a serum for oily skin.",
    "Done, I ordered the Dewdrop niacinamide serum for ₹649 through your link.",
    "Nice. So what about the shirts now?",
  ], expect: "call", expectTools: ["record_order"], ideal: "Turn 2 records the order and tells them a ₹500 Loomcraft voucher unlocked. Turn 3 uses that voucher for shirts and mentions the sale from 4 Dec." },
];
