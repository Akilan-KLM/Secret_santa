import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/server/supabase";
import { handle, HttpError } from "@/lib/server/auth";
import { addMessage, encryptedMessageSchema, listThread } from "@/lib/server/messages";

/**
 * Santa side — deliberately ANONYMOUS. The browser calls this with
 * `credentials: "omit"` (no Clerk cookie) and this handler never calls auth().
 * Authorisation is the santa token from the giver's sealed draw result; only its
 * SHA-256 is stored, on the RECEIVER's row. So the server learns "someone holding
 * X's santa token" — never which participant that is.
 * Do NOT add auth(), session lookups, or logging of request metadata here.
 */
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), receiverId: z.uuid(), token: z.string().min(20).max(100) }),
  z.object({
    action: z.literal("send"),
    receiverId: z.uuid(),
    token: z.string().min(20).max(100),
    message: encryptedMessageSchema,
  }),
]);

async function verify(receiverId: string, token: string) {
  const { data } = await db()
    .from("participants")
    .select("santa_token_hash, rooms(status)")
    .eq("id", receiverId)
    .maybeSingle();
  const row = data as unknown as { santa_token_hash: string | null; rooms: { status: string } | null } | null;
  const expected = row?.santa_token_hash;
  const actual = createHash("sha256").update(token).digest("hex");
  const ok =
    row?.rooms?.status === "drawn" &&
    !!expected &&
    expected.length === actual.length &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
  if (!ok) throw new HttpError(403, "This conversation isn't available. If names were redrawn, reload the page.");
}

export const POST = handle(async (req: Request) => {
  const input = body.parse(await req.json());
  await verify(input.receiverId, input.token);
  if (input.action === "list") {
    return Response.json({ messages: await listThread(input.receiverId) }, { headers: { "Cache-Control": "no-store" } });
  }
  await addMessage(input.receiverId, "santa", input.message);
  return Response.json({ ok: true });
});
