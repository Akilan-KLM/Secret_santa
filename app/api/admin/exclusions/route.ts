import { z } from "zod";
import { db } from "@/lib/server/supabase";
import { getGame, handle, HttpError, requireAdmin } from "@/lib/server/auth";

const pairBody = z.object({ a: z.uuid(), b: z.uuid() }).refine((v) => v.a !== v.b, "Pick two different people");
const ordered = ({ a, b }: { a: string; b: string }) => (a < b ? { a, b } : { a: b, b: a });

async function requireOpen() {
  const game = await getGame();
  if (game.status !== "open") throw new HttpError(409, "Exclusions can't change after the draw. Reset the draw first.");
}

/** Add "these two must not draw each other". */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  await requireOpen();
  const pair = ordered(pairBody.parse(await req.json()));
  const { error } = await db().from("exclusions").upsert(pair, { onConflict: "a,b", ignoreDuplicates: true });
  if (error) {
    if (error.code === "23503") throw new HttpError(404, "One of those people no longer exists.");
    throw error;
  }
  return Response.json({ ok: true });
});

export const DELETE = handle(async (req: Request) => {
  await requireAdmin();
  await requireOpen();
  const pair = ordered(pairBody.parse(await req.json()));
  const { error } = await db().from("exclusions").delete().eq("a", pair.a).eq("b", pair.b);
  if (error) throw error;
  return Response.json({ ok: true });
});
