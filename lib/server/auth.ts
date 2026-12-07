import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "./supabase";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new HttpError(401, "Please sign in");
  return userId;
}

export async function isAdmin(): Promise<boolean> {
  const user = await currentUser();
  if (!user) return false;
  const allowed = adminEmails();
  return user.emailAddresses.some(
    (e) => e.verification?.status === "verified" && allowed.includes(e.emailAddress.toLowerCase()),
  );
}

export async function requireAdmin(): Promise<void> {
  await requireUserId();
  if (!(await isAdmin())) throw new HttpError(403, "Admins only");
}

export type ParticipantRow = {
  id: string;
  display_name: string;
  personal_public_key: string | null;
  personal_key_pin_locked: string | null;
  personal_key_recovery_locked: string | null;
  mailbox_public_key: string;
  mailbox_version: number;
  sealed_result: string | null;
};

/** The participant bound to the signed-in Clerk user, or 404. */
export async function requireParticipant(): Promise<ParticipantRow & { clerk_user_id: string }> {
  const userId = await requireUserId();
  const { data, error } = await db()
    .from("participants")
    .select(
      "id, display_name, clerk_user_id, personal_public_key, personal_key_pin_locked, personal_key_recovery_locked, mailbox_public_key, mailbox_version, sealed_result",
    )
    .eq("clerk_user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "You haven't joined the game yet");
  return data;
}

export async function getGame() {
  const { data, error } = await db().from("game").select("*").eq("id", 1).single();
  if (error) throw error;
  return data as {
    title: string;
    budget_min: number | null;
    budget_max: number;
    currency: string;
    budget_note: string | null;
    exchange_date: string | null;
    invite_token: string;
    status: "open" | "drawn";
    draw_round: number;
    drawn_at: string | null;
  };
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
      if (e && typeof e === "object" && "code" in e && e.code === "PGRST205") {
        console.error("[api] database tables missing — run supabase/migrations/*.sql in the Supabase SQL editor");
        return Response.json(
          { error: "The database isn't set up yet. The admin needs to run the setup SQL in Supabase." },
          { status: 503 },
        );
      }
      const msg = e instanceof Error ? e.message : e && typeof e === "object" && "message" in e ? String(e.message) : "unknown";
      console.error("[api] unexpected error:", msg);
      return Response.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}
