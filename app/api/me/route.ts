import { db } from "@/lib/server/supabase";
import { getGame, handle, isAdmin, requireUserId } from "@/lib/server/auth";

/** Everything the signed-in user's UI needs to decide what to show. */
export const GET = handle(async () => {
  const userId = await requireUserId();
  const [game, admin, me] = await Promise.all([
    getGame(),
    isAdmin(),
    db()
      .from("participants")
      .select("id, display_name, personal_public_key, mailbox_public_key, mailbox_version, sealed_result")
      .eq("clerk_user_id", userId)
      .maybeSingle(),
  ]);
  const { count } = await db().from("participants").select("id", { count: "exact", head: true });
  // Messages my anonymous Santa sent me (my own thread — reveals nothing about who they are).
  const santaMessages =
    me.data && game.status === "drawn"
      ? ((
          await db()
            .from("messages")
            .select("id", { count: "exact", head: true })
            .eq("receiver_id", me.data.id)
            .eq("from_role", "santa")
        ).count ?? 0)
      : 0;

  return Response.json({
    game: {
      title: game.title,
      budgetMin: game.budget_min,
      budgetMax: game.budget_max,
      currency: game.currency,
      budgetNote: game.budget_note,
      exchangeDate: game.exchange_date,
      status: game.status,
      drawnAt: game.drawn_at,
      participantCount: count ?? 0,
    },
    isAdmin: admin,
    participant: me.data
      ? {
          id: me.data.id,
          name: me.data.display_name,
          hasKeys: !!me.data.personal_public_key,
          publicKey: me.data.personal_public_key,
          mailboxPublicKey: me.data.mailbox_public_key,
          mailboxVersion: me.data.mailbox_version,
          hasResult: !!me.data.sealed_result,
          santaMessages,
        }
      : null,
  });
});
