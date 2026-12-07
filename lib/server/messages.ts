import "server-only";
import { z } from "zod";
import { db } from "./supabase";
import { HttpError } from "./auth";

const b64 = (max: number) => z.string().min(1).max(max).regex(/^[A-Za-z0-9+/=]+$/);

export const encryptedMessageSchema = z.object({
  ciphertext: b64(6000),
  iv: b64(32),
  key_for_giftee: b64(400),
  key_for_mailbox: b64(400),
});

export const MESSAGE_COLS = "id, from_role, ciphertext, iv, key_for_giftee, key_for_mailbox, created_at";
const MAX_THREAD = 300;
const MAX_PER_MINUTE = 10;

export async function listThread(receiverId: string) {
  const { data, error } = await db()
    .from("messages")
    .select(MESSAGE_COLS)
    .eq("receiver_id", receiverId)
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function addMessage(
  receiverId: string,
  fromRole: "santa" | "giftee",
  msg: z.infer<typeof encryptedMessageSchema>,
) {
  const since = new Date(Date.now() - 60_000).toISOString();
  const [total, recent] = await Promise.all([
    db().from("messages").select("id", { count: "exact", head: true }).eq("receiver_id", receiverId),
    db()
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("receiver_id", receiverId)
      .eq("from_role", fromRole)
      .gte("created_at", since),
  ]);
  if ((total.count ?? 0) >= MAX_THREAD) throw new HttpError(409, "This conversation is full.");
  if ((recent.count ?? 0) >= MAX_PER_MINUTE) throw new HttpError(429, "Slow down a little — try again in a minute.");
  const { error } = await db().from("messages").insert({ ...msg, receiver_id: receiverId, from_role: fromRole });
  if (error) throw error;
}
