import { db } from "@/lib/server/supabase";
import { getGame, handle, requireAdmin } from "@/lib/server/auth";
import { maskEmail, maskPhone } from "@/lib/validators";

/** Admin dashboard data. Contains statuses only — never pairs (the server has none). */
export const GET = handle(async () => {
  await requireAdmin();
  const game = await getGame();
  const [people, items, profiles, exclusions] = await Promise.all([
    db()
      .from("participants")
      .select("id, display_name, email, phone, clerk_user_id, claimed_at, personal_public_key, sealed_result")
      .order("display_name"),
    db().from("wishlist_items").select("participant_id"),
    db().from("profiles").select("participant_id, has_content"),
    db().from("exclusions").select("a, b"),
  ]);
  if (people.error) throw people.error;

  const itemCount = new Map<string, number>();
  for (const i of items.data ?? []) itemCount.set(i.participant_id, (itemCount.get(i.participant_id) ?? 0) + 1);
  const profileDone = new Set((profiles.data ?? []).filter((p) => p.has_content).map((p) => p.participant_id));

  return Response.json({
    game,
    exclusions: exclusions.data ?? [],
    participants: people.data.map((p) => ({
      id: p.id,
      name: p.display_name,
      joined: !!p.clerk_user_id,
      pinSet: !!p.personal_public_key,
      wishlistDone: (itemCount.get(p.id) ?? 0) > 0 || profileDone.has(p.id),
      itemCount: itemCount.get(p.id) ?? 0,
      inDraw: !!p.sealed_result,
      email: maskEmail(p.email),
      phone: maskPhone(p.phone),
      claimedAt: p.claimed_at,
    })),
  });
});
