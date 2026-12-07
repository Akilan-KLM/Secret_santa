import { currentUser } from "@clerk/nextjs/server";
import { z } from "zod";
import { db } from "@/lib/server/supabase";
import { getGame, handle, HttpError, requireUserId } from "@/lib/server/auth";
import { tokenMatches } from "@/lib/server/token";

const body = z.object({ token: z.string().min(10).max(100), participantId: z.uuid() });

/** Bind the signed-in, email+phone-verified Clerk user to an unclaimed name. Race-safe. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUserId();
  const { token, participantId } = body.parse(await req.json());

  const game = await getGame();
  if (!tokenMatches(token, game.invite_token)) throw new HttpError(404, "This invite link is not valid any more.");
  if (game.status !== "open") throw new HttpError(410, "Names have already been drawn — joining is closed.");

  const user = await currentUser();
  if (!user) throw new HttpError(401, "Please sign in");
  // Email-code verification only (Clerk SMS doesn't support +91 numbers).
  const email = user.emailAddresses.find((e) => e.verification?.status === "verified")?.emailAddress;
  if (!email) throw new HttpError(403, "Please verify your email first");

  const existing = await db().from("participants").select("id").eq("clerk_user_id", userId).maybeSingle();
  if (existing.data) {
    if (existing.data.id === participantId) return Response.json({ ok: true });
    throw new HttpError(409, "Your account is already linked to another name. Ask the admin if this is a mistake.");
  }

  // Conditional update: only succeeds if the name is still unclaimed.
  const { data, error } = await db()
    .from("participants")
    .update({ clerk_user_id: userId, email: email.toLowerCase(), claimed_at: new Date().toISOString() })
    .eq("id", participantId)
    .is("clerk_user_id", null)
    .select("id");
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "That email is already used by another participant.");
    throw error;
  }
  if (!data?.length) throw new HttpError(409, "Someone already claimed this name. Pick yours again or ask the admin.");
  return Response.json({ ok: true });
});
