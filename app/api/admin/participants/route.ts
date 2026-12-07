import { z } from "zod";
import { db, BUCKET } from "@/lib/server/supabase";
import { getGame, handle, HttpError, requireAdmin } from "@/lib/server/auth";
import { newMailbox } from "@/lib/server/mailbox";

async function requireOpen() {
  const game = await getGame();
  if (game.status !== "open") throw new HttpError(409, "Names are drawn. Use Redraw first to change the group.");
}

/** Add names (one per line). Each gets a fresh mailbox keypair. */
export const POST = handle(async (req: Request) => {
  await requireAdmin();
  await requireOpen();
  const { names } = z.object({ names: z.array(z.string().trim().min(1).max(60)).min(1).max(200) }).parse(await req.json());
  const unique = [...new Map(names.map((n) => [n.toLowerCase(), n])).values()];

  const { data: existing } = await db().from("participants").select("display_name");
  const taken = new Set((existing ?? []).map((p) => p.display_name.toLowerCase()));
  const fresh = unique.filter((n) => !taken.has(n.toLowerCase()));
  const skipped = unique.length - fresh.length;
  if (!fresh.length) return Response.json({ added: 0, skipped });

  const rows = await Promise.all(fresh.map(async (display_name) => ({ display_name, ...(await newMailbox()) })));
  const { error } = await db().from("participants").insert(rows);
  if (error) throw error;
  return Response.json({ added: rows.length, skipped });
});

const idBody = z.object({ id: z.uuid(), action: z.enum(["remove", "unclaim"]) });

/**
 * remove  — delete the name entirely.
 * unclaim — free a wrongly-claimed name: unlink the account and wipe its keys + wishlist.
 * Both only before the draw.
 */
export const PATCH = handle(async (req: Request) => {
  await requireAdmin();
  await requireOpen();
  const { id, action } = idBody.parse(await req.json());

  const { data: items } = await db().from("wishlist_items").select("image_path").eq("participant_id", id);
  const paths = (items ?? []).map((i) => i.image_path).filter(Boolean) as string[];
  if (paths.length) await db().storage.from(BUCKET).remove(paths);

  if (action === "remove") {
    const { error } = await db().from("participants").delete().eq("id", id);
    if (error) throw error;
    return Response.json({ ok: true });
  }

  await db().from("wishlist_items").delete().eq("participant_id", id);
  await db().from("profiles").delete().eq("participant_id", id);
  const { error } = await db()
    .from("participants")
    .update({
      clerk_user_id: null,
      email: null,
      phone: null,
      claimed_at: null,
      personal_public_key: null,
      personal_key_pin_locked: null,
      personal_key_recovery_locked: null,
    })
    .eq("id", id);
  if (error) throw error;
  return Response.json({ ok: true });
});
