import type { NextRequest } from "next/server";
import { db } from "@/lib/server/supabase";
import { getGame, handle, HttpError } from "@/lib/server/auth";
import { tokenMatches } from "@/lib/server/token";
import { budgetLabel } from "@/lib/validators";

/** Public: validates the invite token and lists names nobody has claimed yet. */
export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/join/[token]">) => {
  const { token } = await ctx.params;
  const game = await getGame();
  if (!tokenMatches(token, game.invite_token)) throw new HttpError(404, "This invite link is not valid any more. Ask the admin for the new one.");
  if (game.status !== "open") {
    // Not an error for people who already joined: the page sends them to sign in → their giftee.
    return Response.json({ drawn: true, title: game.title, budget: budgetLabel(game.budget_min, game.budget_max, game.currency), exchangeDate: game.exchange_date, names: [] });
  }

  const { data, error } = await db()
    .from("participants")
    .select("id, display_name")
    .is("clerk_user_id", null)
    .order("display_name");
  if (error) throw error;

  return Response.json({
    drawn: false,
    title: game.title,
    budget: budgetLabel(game.budget_min, game.budget_max, game.currency),
    exchangeDate: game.exchange_date,
    names: data.map((p) => ({ id: p.id, name: p.display_name })),
  });
});
