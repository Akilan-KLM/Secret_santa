import { db } from "@/lib/server/supabase";
import { handle, HttpError, requireParticipant } from "@/lib/server/auth";
import { assertOwnPath, encryptedItemSchema, encryptedRecordSchema } from "@/lib/server/records";
import { MAX_ITEMS } from "@/lib/validators";

const ITEM_COLS = "id, ciphertext, iv, key_for_owner, key_for_mailbox, mailbox_version, image_path, image_iv, updated_at";

/** My own encrypted items + profile (opened in the browser with my personal key). */
export const GET = handle(async () => {
  const me = await requireParticipant();
  const [items, profile] = await Promise.all([
    db().from("wishlist_items").select(ITEM_COLS).eq("participant_id", me.id).order("created_at"),
    db()
      .from("profiles")
      .select("ciphertext, iv, key_for_owner, key_for_mailbox, mailbox_version")
      .eq("participant_id", me.id)
      .maybeSingle(),
  ]);
  if (items.error) throw items.error;
  return Response.json({ items: items.data, profile: profile.data ?? null });
});

export const POST = handle(async (req: Request) => {
  const me = await requireParticipant();
  if (!me.personal_public_key) throw new HttpError(409, "Set your Secret PIN first");
  const body = encryptedItemSchema.parse(await req.json());
  assertOwnPath(body.image_path, me.id);

  const { count } = await db()
    .from("wishlist_items")
    .select("id", { count: "exact", head: true })
    .eq("participant_id", me.id);
  if ((count ?? 0) >= MAX_ITEMS) throw new HttpError(409, `You can add up to ${MAX_ITEMS} items`);

  const { data, error } = await db()
    .from("wishlist_items")
    .insert({ ...body, participant_id: me.id })
    .select(ITEM_COLS)
    .single();
  if (error) throw error;
  return Response.json({ item: data });
});

/** Save the encrypted profile (surprise-me + preferences card). */
export const PUT = handle(async (req: Request) => {
  const me = await requireParticipant();
  if (!me.personal_public_key) throw new HttpError(409, "Set your Secret PIN first");
  const raw = await req.json();
  const body = encryptedRecordSchema.parse(raw);
  const hasContent = Boolean(raw?.has_content);
  const { error } = await db()
    .from("profiles")
    .upsert({ ...body, participant_id: me.id, has_content: hasContent, updated_at: new Date().toISOString() });
  if (error) throw error;
  return Response.json({ ok: true });
});
