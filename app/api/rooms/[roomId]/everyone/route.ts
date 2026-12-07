import type { NextRequest } from "next/server";
import { db } from "@/lib/server/supabase";
import { handle, HttpError, requireMember } from "@/lib/server/auth";

/**
 * After the draw: my sealed result + EVERY member's encrypted wishlist in this room.
 * Apart from my own sealed result the payload is identical for every member, so the
 * server never learns whose wishlist I can actually open.
 */
export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]/everyone">) => {
  const { roomId } = await ctx.params;
  const { room, me } = await requireMember(roomId);
  if (room.status !== "drawn") throw new HttpError(409, "Names haven't been drawn yet");
  if (!me.sealed_result) throw new HttpError(409, "You weren't part of this draw.");

  const { data: people, error } = await db()
    .from("participants")
    .select("id, display_name, mailbox_version, mailbox_public_key, clerk_user_id")
    .eq("room_id", room.id)
    .order("id");
  if (error) throw error;
  const ids = people.map((p) => p.id);
  const users = people.map((p) => p.clerk_user_id).filter(Boolean) as string[];
  const [items, profiles, keys] = await Promise.all([
    db()
      .from("wishlist_items")
      .select("id, participant_id, ciphertext, iv, key_for_mailbox, mailbox_version, image_path, image_iv")
      .in("participant_id", ids)
      .order("created_at"),
    db().from("profiles").select("participant_id, ciphertext, iv, key_for_mailbox, mailbox_version").in("participant_id", ids),
    users.length ? db().from("user_keys").select("clerk_user_id, public_key").in("clerk_user_id", users) : { data: [] },
  ]);
  if (items.error) throw items.error;
  const pub = new Map((keys.data ?? []).map((k) => [k.clerk_user_id, k.public_key]));

  return Response.json({
    sealedResult: me.sealed_result,
    // Public keys only — every member gets the same list.
    people: people.map((p) => ({
      id: p.id,
      name: p.display_name,
      mailboxVersion: p.mailbox_version,
      publicKey: p.clerk_user_id ? (pub.get(p.clerk_user_id) ?? null) : null,
      mailboxPublicKey: p.mailbox_public_key,
    })),
    items: items.data,
    profiles: profiles.data ?? [],
  });
});
