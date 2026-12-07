import type { NextRequest } from "next/server";
import { db } from "@/lib/server/supabase";
import { getUserPublicKey, handle, HttpError, requireMember } from "@/lib/server/auth";
import { assertOwnPath, encryptedItemSchema, encryptedRecordSchema } from "@/lib/server/records";
import { MAX_ITEMS } from "@/lib/validators";

type Ctx = RouteContext<"/api/rooms/[roomId]/wishlist">;
const ITEM_COLS = "id, ciphertext, iv, key_for_owner, key_for_mailbox, mailbox_version, image_path, image_iv, updated_at";

/** My own encrypted items + profile in this room. */
export const GET = handle(async (_req: NextRequest, ctx: Ctx) => {
  const { roomId } = await ctx.params;
  const { me } = await requireMember(roomId);
  const [items, profile] = await Promise.all([
    db().from("wishlist_items").select(ITEM_COLS).eq("participant_id", me.id).order("created_at"),
    db()
      .from("profiles")
      .select("ciphertext, iv, key_for_owner, key_for_mailbox, mailbox_version")
      .eq("participant_id", me.id)
      .maybeSingle(),
  ]);
  if (items.error) throw items.error;
  return Response.json({ items: items.data, profile: profile.data ?? null });
});

export const POST = handle(async (req: NextRequest, ctx: Ctx) => {
  const { roomId } = await ctx.params;
  const { me, userId } = await requireMember(roomId);
  if (!(await getUserPublicKey(userId))) throw new HttpError(409, "Set your Secret PIN first");
  const body = encryptedItemSchema.parse(await req.json());
  assertOwnPath(body.image_path, me.id);
  const { count } = await db().from("wishlist_items").select("id", { count: "exact", head: true }).eq("participant_id", me.id);
  if ((count ?? 0) >= MAX_ITEMS) throw new HttpError(409, `You can add up to ${MAX_ITEMS} items`);
  const { error } = await db().from("wishlist_items").insert({ ...body, participant_id: me.id });
  if (error) throw error;
  return Response.json({ ok: true });
});

/** Save my encrypted profile (surprise-me + preferences card). */
export const PUT = handle(async (req: NextRequest, ctx: Ctx) => {
  const { roomId } = await ctx.params;
  const { me, userId } = await requireMember(roomId);
  if (!(await getUserPublicKey(userId))) throw new HttpError(409, "Set your Secret PIN first");
  const raw = await req.json();
  const body = encryptedRecordSchema.parse(raw);
  const { error } = await db()
    .from("profiles")
    .upsert({ ...body, participant_id: me.id, has_content: Boolean(raw?.has_content), updated_at: new Date().toISOString() });
  if (error) throw error;
  return Response.json({ ok: true });
});
