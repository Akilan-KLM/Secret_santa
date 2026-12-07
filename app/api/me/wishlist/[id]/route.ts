import type { NextRequest } from "next/server";
import { db, BUCKET } from "@/lib/server/supabase";
import { handle, HttpError, requireParticipant } from "@/lib/server/auth";
import { assertOwnPath, encryptedItemSchema } from "@/lib/server/records";

/** Replace one of my items (edit, or re-wrap for a new mailbox after a redraw). */
export const PUT = handle(async (req: NextRequest, ctx: RouteContext<"/api/me/wishlist/[id]">) => {
  const me = await requireParticipant();
  const { id } = await ctx.params;
  const body = encryptedItemSchema.parse(await req.json());
  assertOwnPath(body.image_path, me.id);

  const { data: old } = await db()
    .from("wishlist_items")
    .select("image_path")
    .eq("id", id)
    .eq("participant_id", me.id)
    .maybeSingle();
  if (!old) throw new HttpError(404, "Item not found");

  const { error } = await db()
    .from("wishlist_items")
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("participant_id", me.id);
  if (error) throw error;
  if (old.image_path && old.image_path !== body.image_path) {
    await db().storage.from(BUCKET).remove([old.image_path]);
  }
  return Response.json({ ok: true });
});

export const DELETE = handle(async (_req: NextRequest, ctx: RouteContext<"/api/me/wishlist/[id]">) => {
  const me = await requireParticipant();
  const { id } = await ctx.params;
  const { data, error } = await db()
    .from("wishlist_items")
    .delete()
    .eq("id", id)
    .eq("participant_id", me.id)
    .select("image_path");
  if (error) throw error;
  const path = data?.[0]?.image_path;
  if (path) await db().storage.from(BUCKET).remove([path]);
  return Response.json({ ok: true });
});
