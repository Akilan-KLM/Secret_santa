import type { INTERESTS } from "./validators";

type Interest = (typeof INTERESTS)[number];
export type GiftIdea = { title: string; approx: number; interests: Interest[] };

/** Static, offline gift ideas (prices are rough INR guides). */
export const GIFT_IDEAS: GiftIdea[] = [
  { title: "Bestselling paperback + bookmark", approx: 350, interests: ["Books"] },
  { title: "Kindle gift card", approx: 500, interests: ["Books", "Tech & gadgets"] },
  { title: "Book light (clip-on, rechargeable)", approx: 450, interests: ["Books", "Tech & gadgets"] },
  { title: "Wireless earbuds (budget range)", approx: 999, interests: ["Tech & gadgets", "Music", "Fitness"] },
  { title: "Phone stand + cable organiser set", approx: 299, interests: ["Tech & gadgets", "Stationery"] },
  { title: "Mini power bank (10,000 mAh)", approx: 799, interests: ["Tech & gadgets"] },
  { title: "Desk LED lamp", approx: 650, interests: ["Tech & gadgets", "Home decor"] },
  { title: "Box of artisanal chocolates", approx: 450, interests: ["Snacks & sweets"] },
  { title: "Dry-fruit gift hamper", approx: 600, interests: ["Snacks & sweets"] },
  { title: "Assorted cookies tin", approx: 300, interests: ["Snacks & sweets"] },
  { title: "Succulent in a ceramic pot", approx: 299, interests: ["Plants", "Home decor"] },
  { title: "Money plant with self-watering pot", approx: 450, interests: ["Plants"] },
  { title: "Herb-growing kit", approx: 399, interests: ["Plants"] },
  { title: "Specialty coffee beans / filter coffee pack", approx: 450, interests: ["Coffee & tea"] },
  { title: "Insulated travel mug", approx: 499, interests: ["Coffee & tea", "Fitness"] },
  { title: "Assorted green / herbal tea box", approx: 350, interests: ["Coffee & tea", "Self-care"] },
  { title: "French press (small)", approx: 899, interests: ["Coffee & tea"] },
  { title: "Premium notebook + gel pen set", approx: 399, interests: ["Stationery"] },
  { title: "Desk planner 2027", approx: 350, interests: ["Stationery"] },
  { title: "Fountain pen (starter)", approx: 600, interests: ["Stationery"] },
  { title: "Steel water bottle (1 L)", approx: 450, interests: ["Fitness"] },
  { title: "Resistance bands set", approx: 499, interests: ["Fitness"] },
  { title: "Yoga mat", approx: 799, interests: ["Fitness", "Self-care"] },
  { title: "Scented candle set", approx: 450, interests: ["Home decor", "Self-care"] },
  { title: "Fairy lights (warm white)", approx: 299, interests: ["Home decor"] },
  { title: "Photo frame + printed group photo", approx: 399, interests: ["Home decor"] },
  { title: "Minimal wallet / card holder", approx: 599, interests: ["Fashion & accessories"] },
  { title: "Cosy winter socks pack", approx: 299, interests: ["Fashion & accessories", "Self-care"] },
  { title: "Analog watch (budget)", approx: 999, interests: ["Fashion & accessories"] },
  { title: "Rubik's cube / brain-teaser puzzles", approx: 299, interests: ["Games & puzzles"] },
  { title: "Card game (UNO / Exploding Kittens)", approx: 499, interests: ["Games & puzzles"] },
  { title: "500-piece jigsaw puzzle", approx: 450, interests: ["Games & puzzles", "Home decor"] },
  { title: "Spotify / music gift card", approx: 500, interests: ["Music"] },
  { title: "Mini Bluetooth speaker", approx: 899, interests: ["Music", "Tech & gadgets"] },
  { title: "Bath & body gift set", approx: 499, interests: ["Self-care"] },
  { title: "Aroma diffuser + essential oil", approx: 799, interests: ["Self-care", "Home decor"] },
  { title: "Neck / eye pillow for travel", approx: 399, interests: ["Self-care"] },
];

/** Ideas within budget, matching interests first (falls back to anything in budget). */
export function giftIdeasFor(interests: string[], budgetMax: number, budgetMin: number | null = null, limit = 8) {
  const inBudget = GIFT_IDEAS.filter((g) => g.approx <= budgetMax && (budgetMin === null || g.approx >= budgetMin * 0.6));
  const matching = inBudget.filter((g) => g.interests.some((i) => interests.includes(i)));
  const rest = inBudget.filter((g) => !matching.includes(g));
  return [...matching, ...rest].slice(0, limit);
}
