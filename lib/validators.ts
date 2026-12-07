import { z } from "zod";

export const PRIORITIES = ["must", "nice", "surprise"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const INTERESTS = [
  "Books",
  "Tech & gadgets",
  "Snacks & sweets",
  "Plants",
  "Coffee & tea",
  "Stationery",
  "Fitness",
  "Home decor",
  "Fashion & accessories",
  "Games & puzzles",
  "Music",
  "Self-care",
] as const;

export const MAX_ITEMS = 20;

/** https-only product links. */
export const linkSchema = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => {
    if (!v) return true;
    try {
      return new URL(v).protocol === "https:";
    } catch {
      return false;
    }
  }, "Links must start with https://");

export const wishlistItemSchema = z.object({
  title: z.string().trim().min(1, "Add a title").max(120),
  note: z.string().trim().max(500).default(""),
  link: linkSchema.default(""),
  price: z.number().int().min(0).max(1_000_000).nullable().default(null),
  priority: z.enum(PRIORITIES).default("nice"),
});
export type WishlistItem = z.infer<typeof wishlistItemSchema>;

export const profileSchema = z.object({
  surpriseMe: z.boolean().default(false),
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).default([]),
  tshirtSize: z.enum(["", "XS", "S", "M", "L", "XL", "XXL", "3XL"]).default(""),
  favColour: z.string().trim().max(40).default(""),
  dislikes: z.string().trim().max(300).default(""),
  allergies: z.string().trim().max(300).default(""),
});
export type Profile = z.infer<typeof profileSchema>;

export type Store = "amazon" | "flipkart" | "other";
export function storeOf(link: string): Store | null {
  if (!link) return null;
  try {
    const h = new URL(link).hostname.toLowerCase().replace(/^www\./, "");
    if (/(^|\.)amazon\.[a-z.]+$/.test(h) || h === "amzn.in" || h === "amzn.to" || h === "a.co") return "amazon";
    if (h === "flipkart.com" || h.endsWith(".flipkart.com") || h === "fkrt.it" || h === "dl.flipkart.com") return "flipkart";
    return "other";
  } catch {
    return null;
  }
}

/** PIN rules: ≥ 8 chars, not a trivial pattern. Returns an error message or null. */
export function pinProblem(pin: string): string | null {
  if (pin.length < 8) return "Use at least 8 characters";
  if (/^(.)\1+$/.test(pin)) return "Don't repeat one character";
  const lower = pin.toLowerCase();
  const weak = ["12345678", "123456789", "1234567890", "87654321", "password", "qwertyui", "santaclaus", "christmas", "11111111", "abcdefgh"];
  if (weak.some((w) => lower.startsWith(w))) return "That PIN is too easy to guess";
  const seq = "0123456789abcdefghijklmnopqrstuvwxyz";
  if (seq.includes(lower) || seq.split("").reverse().join("").includes(lower)) return "Avoid simple sequences";
  return null;
}

export const gameSettingsSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    budgetMin: z.number().int().min(0).nullable(),
    budgetMax: z.number().int().min(1).max(1_000_000),
    budgetNote: z.string().trim().max(200).nullable(),
    exchangeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  })
  .refine((v) => v.budgetMin === null || v.budgetMin <= v.budgetMax, "Minimum can't be above maximum");

export function formatMoney(n: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
}
export function budgetLabel(min: number | null, max: number, currency = "INR") {
  return min !== null && min > 0 && min !== max
    ? `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`
    : formatMoney(max, currency);
}

export function maskEmail(e: string | null) {
  if (!e) return null;
  const [u, d] = e.split("@");
  return `${u.slice(0, 2)}***@${d}`;
}
export function maskPhone(p: string | null) {
  if (!p) return null;
  return `${p.slice(0, 3)} ••••• ${p.slice(-5)}`;
}
