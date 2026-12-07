import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/server/supabase";
import { getGame, handle, HttpError, requireAdmin } from "@/lib/server/auth";
import { newMailbox, unlockMailbox } from "@/lib/server/mailbox";
import { pairKey, singleCycle } from "@/lib/draw";
import { sealJson, toB64 } from "@/lib/crypto/core";

/**
 * Zero-knowledge draw. Only READY people (joined + PIN set) are drawn; everyone
 * else is left out. The pairing exists only inside this call: each giver's
 * result {receiverId, receiverName, mailboxPrivateKey, santaToken} is sealed to the
 * giver's personal public key. commit_draw() stores the sealed blobs plus a hash of
 * each RECEIVER's santa token (keyed by receiver only), and wipes every
 * server-held mailbox key, in one transaction.
 * NEVER log or return anything derived from `pairs`.
 */
export const POST = handle(async () => {
  await requireAdmin();
  const game = await getGame();
  if (game.status !== "open") throw new HttpError(409, "Names have already been drawn.");

  const [{ data: people, error }, { data: excl, error: exErr }] = await Promise.all([
    db()
      .from("participants")
      .select("id, display_name, clerk_user_id, personal_public_key, mailbox_private_key_server_locked, mailbox_version"),
    db().from("exclusions").select("a, b"),
  ]);
  if (error) throw error;
  if (exErr) throw exErr;

  const ready = people.filter((p) => p.clerk_user_id && p.personal_public_key);
  if (ready.length < 3) throw new HttpError(409, "You need at least 3 people who have joined and set a PIN.");
  if (ready.some((p) => !p.mailbox_private_key_server_locked)) {
    throw new HttpError(500, "Some mailbox keys are missing. Use Reset draw first.");
  }

  const excluded = new Set((excl ?? []).map((e) => pairKey(e.a, e.b)));
  let pairs: Array<[string, string]>;
  try {
    pairs = singleCycle(
      ready.map((p) => p.id),
      excluded,
    );
  } catch (e) {
    if (e instanceof Error && e.message === "exclusions_impossible") {
      throw new HttpError(409, "No valid draw is possible with these exclusion rules. Remove one or two rules and try again.");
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
          round: game.draw_round + 1,
          receiverId,
          receiverName: receiver.display_name,
          mailboxVersion: receiver.mailbox_version,
          mailboxPrivateKey: toB64(mailboxKey),
          santaToken,
        },
        giver.personal_public_key!,
      ),
    });
    tokenHashes.push({ id: receiverId, hash: createHash("sha256").update(santaToken).digest("hex") });
  }
  pairs.length = 0;
  // Decouple the two arrays' order so position doesn't hint at pairs.
  tokenHashes.sort((x, y) => (x.id < y.id ? -1 : 1));
  results.sort((x, y) => (x.id < y.id ? -1 : 1));

  const { error: rpcError } = await db().rpc("commit_draw", {
    results,
    token_hashes: tokenHashes,
    expected_round: game.draw_round,
  });
  if (rpcError) {
    if (rpcError.message.includes("draw_already_done")) throw new HttpError(409, "Names have already been drawn.");
    throw rpcError;
  }
  return Response.json({ ok: true, count: results.length, leftOut: people.length - ready.length });
});

/**
 * Reset draw: throw away every sealed result, santa token and message, and issue
 * brand-new mailbox keypairs (the old ones were deleted at the draw). Owners'
 * browsers re-wrap their wishlist for the new mailbox the next time they open it.
 */
export const DELETE = handle(async () => {
  await requireAdmin();
  const game = await getGame();
  if (game.status !== "drawn") throw new HttpError(409, "There is no draw to reset.");

  const { data: people, error } = await db().from("participants").select("id, mailbox_version");
  if (error) throw error;
  for (const p of people) {
    const mb = await newMailbox();
    const { error: e } = await db()
      .from("participants")
      .update({ ...mb, mailbox_version: p.mailbox_version + 1, sealed_result: null, santa_token_hash: null })
      .eq("id", p.id);
    if (e) throw e;
  }
  await db().from("messages").delete().not("id", "is", null);
  const { error: gErr } = await db()
    .from("game")
    .update({ status: "open", drawn_at: null, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (gErr) throw gErr;
  return Response.json({ ok: true });
});
