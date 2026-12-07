import { db } from "@/lib/server/supabase";
import { handle, requireUserId } from "@/lib/server/auth";

/** User-level state: do I have a Secret PIN (personal keypair) yet? */
export const GET = handle(async () => {
  const userId = await requireUserId();
  const { data } = await db().from("user_keys").select("public_key").eq("clerk_user_id", userId).maybeSingle();
  return Response.json({ hasKeys: !!data, publicKey: data?.public_key ?? null });
});
