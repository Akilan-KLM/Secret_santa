import type { NextRequest } from "next/server";
import { handle, HttpError, requireMember } from "@/lib/server/auth";
import { addMessage, encryptedMessageSchema, listThread } from "@/lib/server/messages";

type Ctx = RouteContext<"/api/rooms/[roomId]/messages">;

/** Giftee side: my thread with my anonymous Santa in this room. Reveals nothing about who they are. */
export const GET = handle(async (_req: NextRequest, ctx: Ctx) => {
  const { roomId } = await ctx.params;
  const { room, me } = await requireMember(roomId);
  if (room.status !== "drawn") return Response.json({ messages: [] });
  return Response.json({ messages: await listThread(me.id) });
});

export const POST = handle(async (req: NextRequest, ctx: Ctx) => {
  const { roomId } = await ctx.params;
  const { room, me } = await requireMember(roomId);
  if (room.status !== "drawn") throw new HttpError(409, "Names haven't been drawn yet.");
  await addMessage(me.id, "giftee", encryptedMessageSchema.parse(await req.json()));
  return Response.json({ ok: true });
});
