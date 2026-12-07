import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db, BUCKET } from "./supabase";
import { HttpError, type Room } from "./auth";
import { newMailbox, unlockMailbox } from "./mailbox";
import { pairKey, singleCycle } from "@/lib/draw";
import { sealJson, toB64 } from "@/lib/crypto/core";

export const MIN_PLAYERS = 3;

/** Today's date in India (YYYY-MM-DD) — reveal dates are calendar days in IST. */
export function todayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export const isRevealDue = (room: Room) => room.status === "open" && room.reveal_date <= todayIST();

type DrawOutcome = { ok: true; count: number; leftOut: number } | { ok: false; reason: string };

/**
 * Zero-knowledge draw for one room. Only READY people (joined + PIN set) are drawn.
 * The pairing exists only inside this call: each giver's result
 * {receiverId, receiverName, mailboxPrivateKey, santaToken} is sealed to the giver's
 * personal public key; commit_room_draw() stores the sealed blobs plus a hash of
 * each RECEIVER's santa token, and wipes every server-held mailbox key — atomically.
 * NEVER log or return anything derived from `pairs`.
 */
export async function drawRoom(room: Room): Promise<DrawOutcome> {
  if (room.status !== "open") return { ok: false, reason: "Names have already been drawn." };

  const [{ data: people, error }, { data: excl, error: exErr }] = await Promise.all([
    db()
      .from("participants")
      .select("id, display_name, clerk_user_id, mailbox_private_key_server_locked, mailbox_version")
      .eq("room_id", room.id),
    db().from("exclusions").select("a, b").eq("room_id", room.id),
  ]);
  if (error) throw error;
  if (exErr) throw exErr;

  const joined = people.filter((p) => p.clerk_user_id);
  const keys = new Map<string, string>();
  if (joined.length) {
    const { data: uk, error: ukErr } = await db()
      .from("user_keys")
      .select("clerk_user_id, public_key")
      .in("clerk_user_id", joined.map((p) => p.clerk_user_id!));
    if (ukErr) throw ukErr;
    for (const k of uk) keys.set(k.clerk_user_id, k.public_key);
  }
  const ready = joined.filter((p) => keys.has(p.clerk_user_id!));
  if (ready.length < MIN_PLAYERS) {
    return { ok: false, reason: `At least ${MIN_PLAYERS} people need to join and set their PIN (${ready.length} so far).` };
  }
  if (ready.some((p) => !p.mailbox_private_key_server_locked)) {
    return { ok: false, reason: "Some mailbox keys are missing. Reset the draw and try again." };
  }

  let pairs: Array<[string, string]>;
  try {
    pairs = singleCycle(
      ready.map((p) => p.id),
      new Set((excl ?? []).map((e) => pairKey(e.a, e.b))),
    );
  } catch (e) {
    if (e instanceof Error && e.message === "exclusions_impossible") {
      return { ok: false, reason: "No valid draw is possible with the “don't pair” rules. Remove a rule." };
    }
    throw e;
  }

  const byId = new Map(ready.map((p) => [p.id, p]));
  const results: { id: string; sealed: string }[] = [];
  const tokenHashes: { id: string; hash: string }[] = [];
  for (const [giverId, receiverId] of pairs) {
    const giver = byId.get(giverId)!;
    const receiver = byId.get(receiverId)!;
    const mailboxKey = await unlockMailbox(receiver.mailbox_private_key_server_locked!);
    const santaToken = randomBytes(32).toString("base64url");
    results.push({
      id: giverId,
      sealed: await sealJson(
        {
          v: 1,
          roomId: room.id,
          round: room.draw_round + 1,
          receiverId,
          receiverName: receiver.display_name,
          mailboxVersion: receiver.mailbox_version,
          mailboxPrivateKey: toB64(mailboxKey),
          santaToken,
        },
        keys.get(giver.clerk_user_id!)!,
      ),
    });
    tokenHashes.push({ id: receiverId, hash: createHash("sha256").update(santaToken).digest("hex") });
  }
  pairs.length = 0;
  results.sort((x, y) => (x.id < y.id ? -1 : 1));
  tokenHashes.sort((x, y) => (x.id < y.id ? -1 : 1));

  const { error: rpcError } = await db().rpc("commit_room_draw", {
    p_room: room.id,
    results,
    token_hashes: tokenHashes,
    expected_round: room.draw_round,
  });
  if (rpcError) {
    if (rpcError.message.includes("draw_already_done")) return { ok: false, reason: "Names have already been drawn." };
    throw rpcError;
  }
  return { ok: true, count: results.length, leftOut: people.length - ready.length };
}

/** Auto-draw on the reveal date (idempotent; the first visitor on/after the date triggers it). */
export async function maybeAutoDraw(room: Room): Promise<{ room: Room; autoDrawProblem: string | null }> {
  if (!isRevealDue(room)) return { room, autoDrawProblem: null };
  const outcome = await drawRoom(room);
  const { data } = await db().from("rooms").select("*").eq("id", room.id).single();
  return { room: (data as Room) ?? room, autoDrawProblem: outcome.ok ? null : outcome.reason };
}

/** Throw away the draw: new mailboxes, no results/tokens/messages, room re-opened. */
export async function resetDraw(room: Room) {
  if (room.status !== "drawn") throw new HttpError(409, "There is no draw to reset.");
  const { data: people, error } = await db().from("participants").select("id, mailbox_version").eq("room_id", room.id);
  if (error) throw error;
  for (const p of people) {
    const mb = await newMailbox();
    const { error: e } = await db()
      .from("participants")
      .update({ ...mb, mailbox_version: p.mailbox_version + 1, sealed_result: null, santa_token_hash: null })
      .eq("id", p.id);
    if (e) throw e;
  }
  const ids = people.map((p) => p.id);
  if (ids.length) await db().from("messages").delete().in("receiver_id", ids);
  const { error: rErr } = await db().from("rooms").update({ status: "open", drawn_at: null }).eq("id", room.id);
  if (rErr) throw rErr;
}

/** Remove photos for the given participants from storage. */
export async function removePhotosFor(participantIds: string[]) {
  for (const id of participantIds) {
    const { data: files } = await db().storage.from(BUCKET).list(id, { limit: 1000 });
    const paths = (files ?? []).map((f) => `${id}/${f.name}`);
    if (paths.length) await db().storage.from(BUCKET).remove(paths);
  }
}
