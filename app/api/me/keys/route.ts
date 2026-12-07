import { z } from "zod";
import { db, BUCKET } from "@/lib/server/supabase";
import { getGame, handle, HttpError, requireParticipant } from "@/lib/server/auth";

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

/** Locked personal key blobs. Refused while PIN-locked. */
export const GET = handle(async () => {
  const me = await requireParticipant();
  const lock = await lockState(me.clerk_user_id);
  if (lock.lockedUntil) {
    return Response.json({ error: "Too many wrong PINs. Try again later.", lockedUntil: lock.lockedUntil }, { status: 423 });
  }
  return Response.json({
    publicKey: me.personal_public_key,
    pinLocked: me.personal_key_pin_locked,
    recoveryLocked: me.personal_key_recovery_locked,
  });
});

const keysBody = z.object({
  publicKey: z.string().min(40).max(200),
  pinLocked: z.string().min(40).max(1000),
  recoveryLocked: z.string().min(40).max(1000),
});

/**
 * First-time key setup, or a fresh start before the draw (forgot PIN AND recovery code).
 * A fresh start wipes the old wishlist, since nobody can decrypt it any more.
 */
export const POST = handle(async (req: Request) => {
  const me = await requireParticipant();
  const body = keysBody.parse(await req.json());
  if (me.personal_public_key) {
    const game = await getGame();
    if (game.status !== "open") {
      throw new HttpError(409, "Names are already drawn. Use your recovery code, or ask the admin for a redraw.");
    }
    const { data: items } = await db().from("wishlist_items").select("image_path").eq("participant_id", me.id);
    const paths = (items ?? []).map((i) => i.image_path).filter(Boolean) as string[];
    if (paths.length) await db().storage.from(BUCKET).remove(paths);
    await db().from("wishlist_items").delete().eq("participant_id", me.id);
    await db().from("profiles").delete().eq("participant_id", me.id);
  }
  const { error } = await db()
    .from("participants")
    .update({
      personal_public_key: body.publicKey,
      personal_key_pin_locked: body.pinLocked,
      personal_key_recovery_locked: body.recoveryLocked,
    })
    .eq("id", me.id);
  if (error) throw error;
  await db().from("pin_attempts").delete().eq("clerk_user_id", me.clerk_user_id);
  return Response.json({ ok: true });
});

/** Change PIN (after unlocking with the old PIN or the recovery code). Same keypair. */
export const PUT = handle(async (req: Request) => {
  const me = await requireParticipant();
  const body = keysBody.parse(await req.json());
  if (body.publicKey !== me.personal_public_key) throw new HttpError(400, "Key mismatch");
  const { error } = await db()
    .from("participants")
    .update({ personal_key_pin_locked: body.pinLocked, personal_key_recovery_locked: body.recoveryLocked })
    .eq("id", me.id);
  if (error) throw error;
  await db().from("pin_attempts").delete().eq("clerk_user_id", me.clerk_user_id);
  return Response.json({ ok: true });
});

/** Report a PIN attempt result from the browser (the PIN itself never leaves the device). */
export const PATCH = handle(async (req: Request) => {
  const me = await requireParticipant();
  const { ok } = z.object({ ok: z.boolean() }).parse(await req.json());
  if (ok) {
    await db().from("pin_attempts").delete().eq("clerk_user_id", me.clerk_user_id);
    return Response.json({ ok: true });
  }
  const { failed } = await lockState(me.clerk_user_id);
  const next = failed + 1;
  const lockedUntil = next >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null;
  await db()
    .from("pin_attempts")
    .upsert({ clerk_user_id: me.clerk_user_id, failed_count: lockedUntil ? 0 : next, locked_until: lockedUntil });
  return Response.json({ remaining: lockedUntil ? 0 : LOCK_AFTER - next, lockedUntil });
});
