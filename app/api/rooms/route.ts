import { db } from "@/lib/server/supabase";
import { handle, HttpError, requireUserId, requireVerifiedEmail, type Room } from "@/lib/server/auth";
import { newMailbox } from "@/lib/server/mailbox";
import { todayIST } from "@/lib/server/rooms";
import { roomCreateSchema } from "@/lib/validators";
import { sendInvites, setNameIfMissing, siteOrigin } from "@/lib/server/invites";

/** Rooms I created or joined. */
export const GET = handle(async () => {
  const userId = await requireUserId();
  const [{ data: owned }, { data: joined }] = await Promise.all([
    db().from("rooms").select("*").eq("owner_clerk_id", userId),
    db().from("participants").select("display_name, rooms(*)").eq("clerk_user_id", userId),
  ]);
  const byId = new Map<string, { room: Room; myName: string | null }>();
  for (const r of (owned ?? []) as Room[]) byId.set(r.id, { room: r, myName: null });
  for (const j of (joined ?? []) as unknown as { display_name: string; rooms: Room | null }[]) {
    if (j.rooms) byId.set(j.rooms.id, { room: j.rooms, myName: j.display_name });
  }
  const ids = [...byId.keys()];
  const counts = new Map<string, { total: number; joined: number }>();
  if (ids.length) {
    const { data: ps } = await db().from("participants").select("room_id, clerk_user_id").in("room_id", ids);
    for (const p of ps ?? []) {
      const c = counts.get(p.room_id) ?? { total: 0, joined: 0 };
      c.total++;
      if (p.clerk_user_id) c.joined++;
      counts.set(p.room_id, c);
    }
  }
  const rooms = [...byId.values()]
    .map(({ room, myName }) => ({
      id: room.id,
      title: room.title,
      revealDate: room.reveal_date,
      status: room.status,
      budgetMin: room.budget_min,
      budgetMax: room.budget_max,
      currency: room.currency,
      isOwner: room.owner_clerk_id === userId,
      myName,
      ...(counts.get(room.id) ?? { total: 0, joined: 0 }),
    }))
    .sort((a, b) => (a.revealDate < b.revealDate ? -1 : 1));
  return Response.json({ rooms });
});

/** Create a room: me (playing) + the other names, budget and reveal date. Returns the invite link token. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUserId();
  const email = await requireVerifiedEmail();
  const body = roomCreateSchema.parse(await req.json());
  if (body.revealDate < todayIST()) throw new HttpError(400, "The reveal date can't be in the past.");

  const names = new Set([body.myName.toLowerCase()]);
  const emails = new Set([email]);
  const others: { name: string; email: string | null }[] = [];
  for (const p of body.names) {
    if (p.email && emails.has(p.email)) throw new HttpError(400, p.email === email ? `${p.email} is your own email — you're already in as ${body.myName}.` : `${p.email} is listed twice.`);
    if (names.has(p.name.toLowerCase())) throw new HttpError(400, `"${p.name}" is listed twice.`);
    names.add(p.name.toLowerCase());
    if (p.email) emails.add(p.email);
    others.push(p);
  }

  const { data: room, error } = await db()
    .from("rooms")
    .insert({
      title: body.title,
      owner_clerk_id: userId,
      budget_min: body.budgetMin,
      budget_max: body.budgetMax,
      budget_note: body.budgetNote || null,
      reveal_date: body.revealDate,
    })
    .select("id, invite_token")
    .single();
  if (error) throw error;

  const now = new Date().toISOString();
  const rows = await Promise.all(
    [{ name: body.myName, email }, ...others].map(async (p, i) => ({
      room_id: room.id,
      display_name: p.name,
      email: p.email,
      ...(await newMailbox()),
      ...(i === 0 ? { clerk_user_id: userId, claimed_at: now } : {}),
    })),
  );
  const { error: pErr } = await db().from("participants").insert(rows);
  if (pErr) {
    await db().from("rooms").delete().eq("id", room.id);
    throw pErr;
  }
  const [invites] = await Promise.all([
    sendInvites(others.flatMap((p) => (p.email ? [p.email] : [])), room.invite_token, siteOrigin(req)),
    setNameIfMissing(userId, body.myName),
  ]);
  return Response.json({ id: room.id, inviteToken: room.invite_token, invites });
});
