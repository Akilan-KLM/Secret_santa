import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, BUCKET } from "@/lib/server/supabase";
import { handle, requireAdmin } from "@/lib/server/auth";

/**
 * DELETE ALL — start over. Removes every participant, wishlist, photo, profile,
 * exclusion rule, message, draw result and PIN-attempt record, re-opens the game
 * and issues a new invite link (the old link stops working).
 * Game settings (title, budget, note, exchange date) are kept.
 * Clerk accounts are not touched; people simply join again with the new link.
 */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  z.object({ confirm: z.literal("DELETE") }).parse(await req.json());

  // 1) photos: every participant folder in the bucket
  const { data: people } = await db().from("participants").select("id");
  for (const p of people ?? []) {
    const { data: files } = await db().storage.from(BUCKET).list(p.id, { limit: 1000 });
    const paths = (files ?? []).map((f) => `${p.id}/${f.name}`);
    if (paths.length) await db().storage.from(BUCKET).remove(paths);
  }

  // 2) rows (children first; `not id is null` = every row, keeps safe-update guards happy)
  const all = <T extends string>(table: T, col = "id") => db().from(table).delete().not(col, "is", null);
  for (const [table, col] of [
    ["messages", "id"],
    ["exclusions", "a"],
    ["wishlist_items", "id"],
    ["profiles", "participant_id"],
    ["participants", "id"],
    ["pin_attempts", "clerk_user_id"],
  ] as const) {
    const { error } = await all(table, col);
    if (error) throw error;
  }

  // 3) re-open the game with a fresh invite link
  const { error } = await db()
    .from("game")
    .update({
      status: "open",
      drawn_at: null,
      invite_token: randomBytes(24).toString("hex"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw error;

  return Response.json({ ok: true, deleted: people?.length ?? 0 });
});
