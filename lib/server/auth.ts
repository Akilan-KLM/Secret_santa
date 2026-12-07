import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "./supabase";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new HttpError(401, "Please sign in");
  return userId;
}

/** The signed-in user's verified email (lower-cased), or 403. */
export async function requireVerifiedEmail(): Promise<string> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "Please sign in");
  const email = user.emailAddresses.find((e) => e.verification?.status === "verified")?.emailAddress;
  if (!email) throw new HttpError(403, "Please verify your email first");
  return email.toLowerCase();
}

/** All of the signed-in user's verified emails (lower-cased), or 403. */
export async function requireVerifiedEmails(): Promise<string[]> {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "Please sign in");
  const emails = user.emailAddresses.filter((e) => e.verification?.status === "verified").map((e) => e.emailAddress.toLowerCase());
  if (!emails.length) throw new HttpError(403, "Please verify your email first");
  return emails;
}

/** Public part of the user's personal keypair (one PIN for all rooms), or null. */
export async function getUserPublicKey(clerkUserId: string): Promise<string | null> {
  const { data } = await db().from("user_keys").select("public_key").eq("clerk_user_id", clerkUserId).maybeSingle();
  return data?.public_key ?? null;
}

export type Room = {
  id: string;
  title: string;
  owner_clerk_id: string;
  budget_min: number | null;
  budget_max: number;
  currency: string;
  budget_note: string | null;
  reveal_date: string;
  invite_token: string;
  status: "open" | "drawn";
  draw_round: number;
  drawn_at: string | null;
  created_at: string;
};

export async function getRoom(roomId: string): Promise<Room> {
  if (!/^[0-9a-f-]{36}$/.test(roomId)) throw new HttpError(404, "Room not found");
  const { data, error } = await db().from("rooms").select("*").eq("id", roomId).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Room not found");
  return data as Room;
}

export type Member = {
  id: string;
  room_id: string;
  display_name: string;
  clerk_user_id: string;
  mailbox_public_key: string;
  mailbox_version: number;
  sealed_result: string | null;
};
const MEMBER_COLS = "id, room_id, display_name, clerk_user_id, mailbox_public_key, mailbox_version, sealed_result";

/** My participant row in this room, or 403. */
export async function requireMember(roomId: string): Promise<{ userId: string; room: Room; me: Member }> {
  const userId = await requireUserId();
  const room = await getRoom(roomId);
  const { data, error } = await db()
    .from("participants")
    .select(MEMBER_COLS)
    .eq("room_id", roomId)
    .eq("clerk_user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(403, "You're not in this room. Open its invite link to join.");
  return { userId, room, me: data as Member };
}

/** Only the room's creator. (They still can't see any pairs — the server has none.) */
export async function requireOwner(roomId: string): Promise<{ userId: string; room: Room }> {
  const userId = await requireUserId();
  const room = await getRoom(roomId);
  if (room.owner_clerk_id !== userId) throw new HttpError(403, "Only the room creator can do this");
  return { userId, room };
}

/** Wrap a route handler: maps HttpError → JSON response, hides internals. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      if (e && typeof e === "object" && "issues" in e) {
        return Response.json({ error: "Invalid input" }, { status: 400 });
      }
      if (e && typeof e === "object" && "code" in e && (e.code === "PGRST205" || e.code === "PGRST202")) {
        console.error("[api] database not migrated — run supabase/migrations/*.sql in order");
        return Response.json(
          { error: "The database isn't set up yet. Run the setup SQL in Supabase." },
          { status: 503 },
        );
      }
      const msg = e instanceof Error ? e.message : e && typeof e === "object" && "message" in e ? String(e.message) : "unknown";
      console.error("[api] unexpected error:", msg);
      return Response.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}
