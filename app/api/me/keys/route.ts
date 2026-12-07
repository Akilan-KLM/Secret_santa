import { z } from "zod";
import { db, BUCKET } from "@/lib/server/supabase";
import { handle, HttpError, requireUserId } from "@/lib/server/auth";

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;

async function lockState(clerkUserId: string) {
  const { data } = await db().from("pin_attempts").select("*").eq("clerk_user_id", clerkUserId).maybeSingle();
  const lockedUntil = data?.locked_until ? new Date(data.locked_until) : null;
  return {
    failed: data?.failed_count ?? 0,
    lockedUntil: lockedUntil && lockedUntil > new Date() ? lockedUntil.toISOString() : null,
  };
}

/** My locked personal key (one per user, used for every room). Refused while PIN-locked. */
export const GET = handle(async () => {
  const userId = await requireUserId();
  const lock = await lockState(userId);
  if (lock.lockedUntil) {
    return Response.json({ error: "Too many wrong PINs. Try again later.", lockedUntil: lock.lockedUntil }, { status: 423 });
  }
  const { data } = await db().from("user_keys").select("*").eq("clerk_user_id", userId).maybeSingle();
  if (!data) throw new HttpError(404, "You haven't set a Secret PIN yet");
  return Response.json({ publicKey: data.public_key, pinLocked: data.pin_locked, recoveryLocked: data.recovery_locked });
});

const keysBody = z.object({
  publicKey: z.string().min(40).max(200),
  pinLocked: z.string().min(40).max(1000),
  recoveryLocked: z.string().min(40).max(1000),
});

/**
 * First-time PIN setup, or a fresh start (forgot PIN AND recovery code).
 * A fresh start is refused if I'm in any room that has already drawn, and it wipes
 * my wishlists in open rooms (nobody can decrypt them any more).
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUserId();
  const body = keysBody.parse(await req.json());
  const { data: existing } = await db().from("user_keys").select("clerk_user_id").eq("clerk_user_id", userId).maybeSingle();

  if (existing) {
    const { data: mine } = await db().from("participants").select("id, rooms(status)").eq("clerk_user_id", userId);
    const rows = (mine ?? []) as unknown as { id: string; rooms: { status: string } | null }[];
    if (rows.some((r) => r.rooms?.status === "drawn")) {
      throw new HttpError(409, "One of your rooms has already drawn names. Use your recovery code, or ask that room's creator to reset the draw.");
    }
    const ids = rows.map((r) => r.id);
    if (ids.length) {
      const { data: items } = await db().from("wishlist_items").select("image_path").in("participant_id", ids);
      const paths = (items ?? []).map((i) => i.image_path).filter(Boolean) as string[];
      if (paths.length) await db().storage.from(BUCKET).remove(paths);
      await db().from("wishlist_items").delete().in("participant_id", ids);
      await db().from("profiles").delete().in("participant_id", ids);
    }
  }

  const { error } = await db().from("user_keys").upsert({
    clerk_user_id: userId,
    public_key: body.publicKey,
    pin_locked: body.pinLocked,
    recovery_locked: body.recoveryLocked,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  await db().from("pin_attempts").delete().eq("clerk_user_id", userId);
  return Response.json({ ok: true });
});

/** Change PIN (after unlocking with the old PIN or the recovery code). Same keypair. */
export const PUT = handle(async (req: Request) => {
  const userId = await requireUserId();
  const body = keysBody.parse(await req.json());
  const { data } = await db().from("user_keys").select("public_key").eq("clerk_user_id", userId).maybeSingle();
  if (!data || data.public_key !== body.publicKey) throw new HttpError(400, "Key mismatch");
  const { error } = await db()
    .from("user_keys")
    .update({ pin_locked: body.pinLocked, recovery_locked: body.recoveryLocked, updated_at: new Date().toISOString() })
    .eq("clerk_user_id", userId);
  if (error) throw error;
  await db().from("pin_attempts").delete().eq("clerk_user_id", userId);
  return Response.json({ ok: true });
});

/** Report a PIN attempt result from the browser (the PIN itself never leaves the device). */
export const PATCH = handle(async (req: Request) => {
  const userId = await requireUserId();
  const { ok } = z.object({ ok: z.boolean() }).parse(await req.json());
  if (ok) {
    await db().from("pin_attempts").delete().eq("clerk_user_id", userId);
    return Response.json({ ok: true });
  }
  const { failed } = await lockState(userId);
  const next = failed + 1;
  const lockedUntil = next >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null;
  await db().from("pin_attempts").upsert({ clerk_user_id: userId, failed_count: lockedUntil ? 0 : next, locked_until: lockedUntil });
  return Response.json({ remaining: lockedUntil ? 0 : LOCK_AFTER - next, lockedUntil });
});
