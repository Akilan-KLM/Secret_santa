import type { NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, BUCKET } from "@/lib/server/supabase";
import { handle, HttpError, requireOwner } from "@/lib/server/auth";
import { drawRoom, resetDraw } from "@/lib/server/rooms";
import { newMailbox } from "@/lib/server/mailbox";
import { emailSchema, personSchema } from "@/lib/validators";
import { sendInvites, siteOrigin } from "@/lib/server/invites";

type Ctx = RouteContext<"/api/rooms/[roomId]/manage">;

/** Creator's view: who joined / set a PIN / made a wishlist, plus rules. Never pairs (the server has none). */
export const GET = handle(async (_req: NextRequest, ctx: Ctx) => {
  const { roomId } = await ctx.params;
  const { room } = await requireOwner(roomId);
  const { data: people, error } = await db()
    .from("participants")
    .select("id, display_name, email, clerk_user_id, sealed_result")
    .eq("room_id", room.id)
    .order("display_name");
  if (error) throw error;
  const ids = people.map((p) => p.id);
  const joinedUsers = people.map((p) => p.clerk_user_id).filter(Boolean) as string[];
  const [items, profiles, keys, exclusions] = await Promise.all([
    ids.length ? db().from("wishlist_items").select("participant_id").in("participant_id", ids) : { data: [] },
    ids.length ? db().from("profiles").select("participant_id, has_content").in("participant_id", ids) : { data: [] },
    joinedUsers.length ? db().from("user_keys").select("clerk_user_id").in("clerk_user_id", joinedUsers) : { data: [] },
    db().from("exclusions").select("a, b").eq("room_id", room.id),
  ]);
  const itemCount = new Map<string, number>();
  for (const i of items.data ?? []) itemCount.set(i.participant_id, (itemCount.get(i.participant_id) ?? 0) + 1);
  const profileDone = new Set((profiles.data ?? []).filter((p) => p.has_content).map((p) => p.participant_id));
  const withKeys = new Set((keys.data ?? []).map((k) => k.clerk_user_id));

  return Response.json({
    participants: people.map((p) => ({
      id: p.id,
      name: p.display_name,
      joined: !!p.clerk_user_id,
      pinSet: !!p.clerk_user_id && withKeys.has(p.clerk_user_id),
      wishlistDone: (itemCount.get(p.id) ?? 0) > 0 || profileDone.has(p.id),
      itemCount: itemCount.get(p.id) ?? 0,
      inDraw: !!p.sealed_result,
      email: p.email,
      isMe: p.clerk_user_id === room.owner_clerk_id,
    })),
    exclusions: exclusions.data ?? [],
  });
});

const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("addNames"), people: z.array(personSchema).min(1).max(200) }),
  z.object({ action: z.literal("editEmail"), id: z.uuid(), email: emailSchema }),
  z.object({ action: z.literal("resendInvite"), id: z.uuid() }),
  z.object({ action: z.literal("inviteAll") }),
  z.object({ action: z.literal("removeName"), id: z.uuid() }),
  z.object({ action: z.literal("unclaim"), id: z.uuid() }),
  z.object({ action: z.literal("addRule"), a: z.uuid(), b: z.uuid() }),
  z.object({ action: z.literal("removeRule"), a: z.uuid(), b: z.uuid() }),
  z.object({ action: z.literal("newInvite") }),
  z.object({ action: z.literal("drawNow") }),
  z.object({ action: z.literal("resetDraw") }),
]);

/** All creator actions for a room. */
export const POST = handle(async (req: NextRequest, ctx: Ctx) => {
  const { roomId } = await ctx.params;
  const { room, userId } = await requireOwner(roomId);
  const a = action.parse(await req.json());
  const open = () => {
    if (room.status !== "open") throw new HttpError(409, "Names are drawn. Reset the draw first to change the group.");
  };
  const inRoom = async (...ids: string[]) => {
    const { data } = await db().from("participants").select("id").eq("room_id", room.id).in("id", ids);
    if ((data ?? []).length !== new Set(ids).size) throw new HttpError(404, "Person not found in this room");
  };

  switch (a.action) {
    case "addNames": {
      open();
      const { data: existing } = await db().from("participants").select("display_name, email").eq("room_id", room.id);
      const names = new Set((existing ?? []).map((p) => p.display_name.toLowerCase()));
      const emails = new Set((existing ?? []).map((p) => p.email?.toLowerCase()).filter(Boolean));
      const fresh: { name: string; email: string | null }[] = [];
      const skipped: string[] = [];
      for (const p of a.people) {
        if (names.has(p.name.toLowerCase()) || (p.email && emails.has(p.email))) {
          skipped.push(p.name);
          continue;
        }
        names.add(p.name.toLowerCase());
        if (p.email) emails.add(p.email);
        fresh.push(p);
      }
      if (fresh.length) {
        const rows = await Promise.all(
          fresh.map(async (p) => ({ room_id: room.id, display_name: p.name, email: p.email, ...(await newMailbox()) })),
        );
        const { error } = await db().from("participants").insert(rows);
        if (error) throw error;
      }
      const invites = await sendInvites(fresh.flatMap((p) => (p.email ? [p.email] : [])), room.invite_token, siteOrigin(req));
      return Response.json({ added: fresh.length, skipped, invites });
    }
    case "editEmail": {
      open();
      await inRoom(a.id);
      const { data, error } = await db()
        .from("participants")
        .update({ email: a.email })
        .eq("id", a.id)
        .is("clerk_user_id", null)
        .select("id");
      if (error) {
        if (error.code === "23505") throw new HttpError(409, "Someone else in this room already has that email.");
        throw error;
      }
      if (!data?.length) throw new HttpError(409, "They've already joined. Unclaim them first to change the email.");
      const invites = await sendInvites([a.email], room.invite_token, siteOrigin(req));
      return Response.json({ ok: true, invites });
    }
    case "resendInvite":
    case "inviteAll": {
      open();
      let q = db().from("participants").select("email").eq("room_id", room.id).is("clerk_user_id", null);
      if (a.action === "resendInvite") q = q.eq("id", a.id);
      const { data, error } = await q;
      if (error) throw error;
      const list = (data ?? []).map((p) => p.email).filter(Boolean) as string[];
      if (!list.length) throw new HttpError(400, a.action === "resendInvite" ? "This person has no email. Add one first." : "Nobody left to email: everyone with an email has joined.");
      const invites = await sendInvites(list, room.invite_token, siteOrigin(req));
      return Response.json({ invites });
    }
    case "removeName":
    case "unclaim": {
      open();
      await inRoom(a.id);
      const { data: p } = await db().from("participants").select("clerk_user_id").eq("id", a.id).single();
      if (p?.clerk_user_id === userId) throw new HttpError(400, "You can't remove yourself — delete the room instead.");
      const { data: items } = await db().from("wishlist_items").select("image_path").eq("participant_id", a.id);
      const paths = (items ?? []).map((i) => i.image_path).filter(Boolean) as string[];
      if (paths.length) await db().storage.from(BUCKET).remove(paths);
      if (a.action === "removeName") {
        const { error } = await db().from("participants").delete().eq("id", a.id);
        if (error) throw error;
      } else {
        await db().from("wishlist_items").delete().eq("participant_id", a.id);
        await db().from("profiles").delete().eq("participant_id", a.id);
        const { error } = await db()
          .from("participants")
          .update({ clerk_user_id: null, claimed_at: null })
          .eq("id", a.id);
        if (error) throw error;
      }
      return Response.json({ ok: true });
    }
    case "addRule":
    case "removeRule": {
      open();
      if (a.a === a.b) throw new HttpError(400, "Pick two different people");
      await inRoom(a.a, a.b);
      const pair = a.a < a.b ? { a: a.a, b: a.b } : { a: a.b, b: a.a };
      const { error } =
        a.action === "addRule"
          ? await db().from("exclusions").upsert({ room_id: room.id, ...pair }, { onConflict: "a,b", ignoreDuplicates: true })
          : await db().from("exclusions").delete().eq("a", pair.a).eq("b", pair.b);
      if (error) throw error;
      return Response.json({ ok: true });
    }
    case "newInvite": {
      const token = randomBytes(24).toString("hex");
      const { error } = await db().from("rooms").update({ invite_token: token }).eq("id", room.id);
      if (error) throw error;
      return Response.json({ token });
    }
    case "drawNow": {
      const outcome = await drawRoom(room);
      if (!outcome.ok) throw new HttpError(409, outcome.reason);
      return Response.json(outcome);
    }
    case "resetDraw": {
      await resetDraw(room);
      return Response.json({ ok: true });
    }
  }
});
