import { getGame, handle, HttpError, requireParticipant } from "@/lib/server/auth";
import { addMessage, encryptedMessageSchema, listThread } from "@/lib/server/messages";

/**
 * Giftee side (signed in as myself): my thread with my anonymous Santa.
 * Reading my own thread reveals nothing about who my Santa is.
 */
export const GET = handle(async () => {
  const me = await requireParticipant();
  const game = await getGame();
  if (game.status !== "drawn") return Response.json({ messages: [] });
  return Response.json({ messages: await listThread(me.id) });
});

/** Reply to my Santa. */
export const POST = handle(async (req: Request) => {
  const me = await requireParticipant();
  const game = await getGame();
  if (game.status !== "drawn") throw new HttpError(409, "Names haven't been drawn yet.");
  await addMessage(me.id, "giftee", encryptedMessageSchema.parse(await req.json()));
  return Response.json({ ok: true });
});
