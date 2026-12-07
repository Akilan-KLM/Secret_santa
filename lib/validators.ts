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

const roomFields = {
  title: z.string().trim().min(1, "Give your room a name").max(80),
  budgetMin: z.number().int().min(0).nullable(),
  budgetMax: z.number().int().min(1).max(1_000_000),
  budgetNote: z.string().trim().max(200).nullable(),
  revealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a reveal date"),
};
const budgetOk = (v: { budgetMin: number | null; budgetMax: number }) => v.budgetMin === null || v.budgetMin <= v.budgetMax;

export const roomSettingsSchema = z.object(roomFields).refine(budgetOk, "Minimum can't be above maximum");

export const nameSchema = z.string().trim().min(1).max(60);
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("That email doesn't look right").max(254));
/** A person in a room. The email is optional: with one, only that email can join as this name. */
export const personSchema = z.object({ name: nameSchema, email: emailSchema.nullable().default(null) });
export type Person = z.infer<typeof personSchema>;

export const roomCreateSchema = z
  .object({
    ...roomFields,
    myName: nameSchema,
    names: z.array(personSchema).min(2, "Add at least 2 other people").max(200),
  })
  .refine(budgetOk, "Minimum can't be above maximum");
export type RoomCreate = z.infer<typeof roomCreateSchema>;

export type PersonRow = { name: string; email: string };

/**
 * Check the "Name" + "Email (optional)" rows from the form. Empty rows are ignored.
 * Returns the valid people and one readable error per bad row (duplicates included).
 */
export function checkPeople(rows: PersonRow[]): { people: Person[]; errors: string[] } {
  const people: Person[] = [];
  const errors: string[] = [];
  const names = new Set<string>();
  const emails = new Set<string>();
  rows.forEach((row, i) => {
    const name = row.name.trim();
    const rawEmail = row.email.trim();
    if (!name && !rawEmail) return;
    const where = `Row ${i + 1}`;
    if (!name) return void errors.push(`${where}: add a name`);
    const parsed = personSchema.safeParse({ name, email: rawEmail || null });
    if (!parsed.success) return void errors.push(`${where}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    const p = parsed.data;
    if (names.has(p.name.toLowerCase())) return void errors.push(`${where}: "${p.name}" is listed twice`);
    if (p.email && emails.has(p.email)) return void errors.push(`${where}: ${p.email} is listed twice`);
    names.add(p.name.toLowerCase());
    if (p.email) emails.add(p.email);
    people.push(p);
  });
  return { people, errors };
}

export function formatMoney(n: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
}
export function budgetLabel(min: number | null, max: number, currency = "INR") {
  return min !== null && min > 0 && min !== max
    ? `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`
    : formatMoney(max, currency);
}
