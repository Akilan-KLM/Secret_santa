import type { NextRequest } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { z } from "zod";
import { db } from "@/lib/server/supabase";
import { handle, HttpError, requireUserId, requireVerifiedEmails, type Room } from "@/lib/server/auth";
import { setNameIfMissing } from "@/lib/server/invites";
import { budgetLabel } from "@/lib/validators";

async function roomByToken(token: string): Promise<Room> {
  if (!/^[0-9a-f]{20,100}$/.test(token)) throw new HttpError(404, "This invite link isn't valid.");
  const { data, error } = await db().from("rooms").select("*").eq("invite_token", token).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "This invite link isn't valid any more. Ask the room creator for the new one.");
  return data as Room;
}

/** The unclaimed name the room creator reserved for one of these emails, if any. */
async function reservedFor(roomId: string, emails: string[]) {
  if (!emails.length) return null;
  const { data, error } = await db()
    .from("participants")
    .select("id, display_name, clerk_user_id")
    .eq("room_id", roomId)
    .in("email", emails)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Unclaimed names that have no email: anyone with the link can pick one. */
async function openNames(roomId: string) {
  const { data, error } = await db()
    .from("participants")
    .select("id, display_name")
    .eq("room_id", roomId)
    .is("clerk_user_id", null)
    .is("email", null)
    .order("display_name");
  if (error) throw error;
  return data.map((p) => ({ id: p.id, name: p.display_name }));
}

/**
 * Public: room summary. Signed-in visitors also learn whether they're already in, and which name
 * (if any) is reserved for their verified email. Never lists other people's names or emails.
 */
export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/join/[token]">) => {
  const { token } = await ctx.params;
  const room = await roomByToken(token);
  const { userId } = await auth();

  let alreadyMember = false;
  let matchName: string | null = null;
  let signedInAs: string | null = null;
  let names: { id: string; name: string }[] = [];
  if (userId) {
    const { data } = await db().from("participants").select("id").eq("room_id", room.id).eq("clerk_user_id", userId).maybeSingle();
    alreadyMember = !!data;
    if (!alreadyMember) {
      const user = await currentUser();
      const emails = (user?.emailAddresses ?? [])
        .filter((e) => e.verification?.status === "verified")
        .map((e) => e.emailAddress.toLowerCase());
      signedInAs = emails[0] ?? null;
      const match = await reservedFor(room.id, emails);
      if (match && !match.clerk_user_id) matchName = match.display_name;
      if (!match && room.status === "open") names = await openNames(room.id);
    }
  }

  return Response.json({
    roomId: room.id,
    title: room.title,
    budget: budgetLabel(room.budget_min, room.budget_max, room.currency),
    revealDate: room.reveal_date,
    drawn: room.status === "drawn",
    alreadyMember,
    matchName,
    signedInAs,
    names,
  });
});

/**
 * Join. If the creator reserved a name for your verified email, you get that name (whatever you picked).
 * Otherwise you may pick a name that has no email. Race-safe.
 */
export const POST = handle(async (req: NextRequest, ctx: RouteContext<"/api/join/[token]">) => {
  const { token } = await ctx.params;
  const userId = await requireUserId();
  const room = await roomByToken(token);

  const existing = await db().from("participants").select("id").eq("room_id", room.id).eq("clerk_user_id", userId).maybeSingle();
  if (existing.data) return Response.json({ ok: true, roomId: room.id });
  if (room.status !== "open") throw new HttpError(410, "Names have already been drawn in this room — joining is closed.");

  const emails = await requireVerifiedEmails();
  let match = await reservedFor(room.id, emails);
  if (!match) {
    const { participantId } = z.object({ participantId: z.uuid().optional() }).parse(await req.json().catch(() => ({})));
    if (!participantId) {
      throw new HttpError(403, `${emails[0]} isn't on this room's list. Pick your name, or sign in with the email the room creator added for you.`);
    }
    const { data, error } = await db()
      .from("participants")
      .select("id, display_name, clerk_user_id, email")
      .eq("id", participantId)
      .eq("room_id", room.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, "That name isn't in this room.");
    if (data.email) throw new HttpError(403, `“${data.display_name}” is reserved for another email. Sign in with the email the room creator added for you.`);
    match = data;
  }
  if (match.clerk_user_id) throw new HttpError(409, `“${match.display_name}” has already joined from another account. Ask the room creator to Unclaim it.`);

  const { data, error } = await db()
    .from("participants")
    .update({ clerk_user_id: userId, claimed_at: new Date().toISOString() })
    .eq("id", match.id)
    .is("clerk_user_id", null)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new HttpError(409, `“${match.display_name}” has already joined from another account.`);
  await setNameIfMissing(userId, match.display_name);
  return Response.json({ ok: true, roomId: room.id, name: match.display_name });
});
