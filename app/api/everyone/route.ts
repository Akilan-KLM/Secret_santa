import { db } from "@/lib/server/supabase";
import { getGame, handle, HttpError, requireParticipant } from "@/lib/server/auth";

/**
 * After the draw: my sealed result + EVERY participant's encrypted wishlist.
 * The payload (apart from my own sealed result) is identical for everyone, so
 * the server never learns whose wishlist I can actually open.
 */
export const GET = handle(async () => {
  const me = await requireParticipant();
  const game = await getGame();
  if (game.status !== "drawn") throw new HttpError(409, "Names haven't been drawn yet");
  if (!me.sealed_result) throw new HttpError(409, "You weren't part of this draw. Ask the admin.");

  const [people, items, profiles] = await Promise.all([
    db().from("participants").select("id, display_name, mailbox_version, personal_public_key, mailbox_public_key").order("id"),
    db()
      .from("wishlist_items")
      .select("id, participant_id, ciphertext, iv, key_for_mailbox, mailbox_version, image_path, image_iv")
      .order("created_at"),
    db().from("profiles").select("participant_id, ciphertext, iv, key_for_mailbox, mailbox_version"),
  ]);
  if (people.error) throw people.error;
  if (items.error) throw items.error;
  if (profiles.error) throw profiles.error;

  return Response.json({
    sealedResult: me.sealed_result,
    // Public keys only — everyone gets the same list.
    people: people.data.map((p) => ({
      id: p.id,
      name: p.display_name,
      mailboxVersion: p.mailbox_version,
      publicKey: p.personal_public_key,
      mailboxPublicKey: p.mailbox_public_key,
    })),
    items: items.data,
    profiles: profiles.data,
  });
});
