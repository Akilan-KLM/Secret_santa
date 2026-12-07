import type { NextRequest } from "next/server";
import { db } from "@/lib/server/supabase";
import { getUserPublicKey, handle, HttpError, requireMember, requireOwner } from "@/lib/server/auth";
import { maybeAutoDraw, removePhotosFor, todayIST } from "@/lib/server/rooms";
import { roomSettingsSchema } from "@/lib/validators";

/** Room home for a member. On/after the reveal date this triggers the automatic draw. */
export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]">) => {
  const { roomId } = await ctx.params;
  const { userId, room: r0, me } = await requireMember(roomId);
  const { room, autoDrawProblem } = await maybeAutoDraw(r0);

  const [{ data: freshMe }, publicKey, { count: total }, { count: joined }] = await Promise.all([
    db().from("participants").select("sealed_result, mailbox_version, mailbox_public_key").eq("id", me.id).single(),
    getUserPublicKey(userId),
    db().from("participants").select("id", { count: "exact", head: true }).eq("room_id", room.id),
    db().from("participants").select("id", { count: "exact", head: true }).eq("room_id", room.id).not("clerk_user_id", "is", null),
  ]);
  const santaMessages =
    room.status === "drawn"
      ? ((await db().from("messages").select("id", { count: "exact", head: true }).eq("receiver_id", me.id).eq("from_role", "santa")).count ?? 0)
      : 0;
  const isOwner = room.owner_clerk_id === userId;

  return Response.json({
    room: {
      id: room.id,
      title: room.title,
      budgetMin: room.budget_min,
      budgetMax: room.budget_max,
      currency: room.currency,
      budgetNote: room.budget_note,
      revealDate: room.reveal_date,
      status: room.status,
      drawnAt: room.drawn_at,
      total: total ?? 0,
      joined: joined ?? 0,
      today: todayIST(),
      inviteToken: isOwner ? room.invite_token : null,
    },
    isOwner,
    autoDrawProblem,
    me: {
      participantId: me.id,
      name: me.display_name,
      hasKeys: !!publicKey,
      publicKey,
      mailboxPublicKey: freshMe?.mailbox_public_key ?? me.mailbox_public_key,
      mailboxVersion: freshMe?.mailbox_version ?? me.mailbox_version,
      hasResult: !!freshMe?.sealed_result,
      santaMessages,
    },
  });
});

/** Creator: edit title, budget, note, reveal date. Budget and date lock once drawn. */
export const PUT = handle(async (req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]">) => {
  const { roomId } = await ctx.params;
  const { room } = await requireOwner(roomId);
  const s = roomSettingsSchema.parse(await req.json());
  if (room.status === "drawn") {
    const changed = s.budgetMax !== room.budget_max || (s.budgetMin ?? null) !== room.budget_min || s.revealDate !== room.reveal_date;
    if (changed) throw new HttpError(409, "Budget and reveal date are locked after the draw.");
  } else if (s.revealDate !== room.reveal_date && s.revealDate < todayIST()) {
    throw new HttpError(400, "The reveal date can't be in the past.");
  }
  const { error } = await db()
    .from("rooms")
    .update({
      title: s.title,
      budget_min: s.budgetMin,
      budget_max: s.budgetMax,
      budget_note: s.budgetNote || null,
      reveal_date: s.revealDate,
    })
    .eq("id", room.id);
  if (error) throw error;
  return Response.json({ ok: true });
});

/** Creator: delete the room and everything in it (names, wishlists, photos, rules, messages, results). */
export const DELETE = handle(async (_req: NextRequest, ctx: RouteContext<"/api/rooms/[roomId]">) => {
  const { roomId } = await ctx.params;
  const { room } = await requireOwner(roomId);
  const { data: people } = await db().from("participants").select("id").eq("room_id", room.id);
  await removePhotosFor((people ?? []).map((p) => p.id));
  const { error } = await db().from("rooms").delete().eq("id", room.id); // cascades
  if (error) throw error;
  return Response.json({ ok: true });
});
