import { randomBytes } from "node:crypto";
import { db } from "@/lib/server/supabase";
import { getGame, handle, HttpError, requireAdmin } from "@/lib/server/auth";
import { gameSettingsSchema } from "@/lib/validators";

export const PUT = handle(async (req: Request) => {
  await requireAdmin();
  const s = gameSettingsSchema.parse(await req.json());
  const game = await getGame();
  const budgetChanged = s.budgetMax !== game.budget_max || (s.budgetMin ?? null) !== game.budget_min;
  if (game.status === "drawn" && budgetChanged) {
    throw new HttpError(409, "The budget is locked after the draw.");
  }
  if (s.exchangeDate && s.exchangeDate < new Date().toISOString().slice(0, 10) && s.exchangeDate !== game.exchange_date) {
    throw new HttpError(400, "The exchange date can't be in the past.");
  }
  const { error } = await db()
    .from("game")
    .update({
      title: s.title,
      budget_min: s.budgetMin,
      budget_max: s.budgetMax,
      budget_note: s.budgetNote || null,
      exchange_date: s.exchangeDate,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw error;
  return Response.json({ ok: true });
});

/** Regenerate the invite link — the old one stops working immediately. */
export const POST = handle(async () => {
  await requireAdmin();
  const token = randomBytes(24).toString("hex");
  const { error } = await db().from("game").update({ invite_token: token }).eq("id", 1);
  if (error) throw error;
  return Response.json({ token });
});
