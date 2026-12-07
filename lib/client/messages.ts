import { decryptRecord, encryptRecord, open } from "@/lib/crypto/core";
import { api, ApiError } from "./api";

export const MAX_MESSAGE = 800;

type StoredMessage = {
  id: string;
  from_role: "santa" | "giftee";
  ciphertext: string;
  iv: string;
  key_for_giftee: string;
  key_for_mailbox: string;
  created_at: string;
};
export type ChatMessage = { id: string; from: "santa" | "giftee"; text: string; at: string };

/** Every message is readable by exactly two keys: the giftee's personal key and their mailbox key (held by the Santa). */
async function encrypt(text: string, gifteePublicKey: string, gifteeMailboxPublicKey: string) {
  const clean = text.trim().slice(0, MAX_MESSAGE);
  const rec = await encryptRecord({ text: clean }, gifteePublicKey, gifteeMailboxPublicKey);
  return { ciphertext: rec.ciphertext, iv: rec.iv, key_for_giftee: rec.key_for_owner, key_for_mailbox: rec.key_for_mailbox };
}

async function decryptAll(msgs: StoredMessage[], key: CryptoKey, via: "giftee" | "mailbox"): Promise<ChatMessage[]> {
  const out: ChatMessage[] = [];
  for (const m of msgs) {
    try {
      const k = await open(via === "giftee" ? m.key_for_giftee : m.key_for_mailbox, key);
      const { text } = await decryptRecord<{ text: string }>(m, k);
      out.push({ id: m.id, from: m.from_role, text: String(text ?? ""), at: m.created_at });
    } catch {
      /* skip anything we can't open */
    }
  }
  return out;
}

// ------------------------------------------------------------------ giftee side (signed in)
export async function loadMyThread(roomId: string, personalKey: CryptoKey) {
  const { messages } = await api<{ messages: StoredMessage[] }>(`/api/rooms/${roomId}/messages`);
  return decryptAll(messages, personalKey, "giftee");
}
export async function replyToSanta(roomId: string, text: string, myPublicKey: string, myMailboxPublicKey: string) {
  await api(`/api/rooms/${roomId}/messages`, { method: "POST", json: await encrypt(text, myPublicKey, myMailboxPublicKey) });
}

// ------------------------------------------------------------------ santa side (anonymous, NO cookies)
export type SantaThread = {
  receiverId: string;
  token: string;
  mailboxKey: CryptoKey;
  gifteePublicKey: string;
  gifteeMailboxPublicKey: string;
};

async function anonymous<T>(json: unknown): Promise<T> {
  const res = await fetch("/api/santa-thread", {
    method: "POST",
    credentials: "omit", // never send the Clerk session — the server must not know who the Santa is
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(json),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "Something went wrong");
  return data as T;
}

export async function loadSantaThread(t: SantaThread) {
  const { messages } = await anonymous<{ messages: StoredMessage[] }>({
    action: "list",
    receiverId: t.receiverId,
    token: t.token,
  });
  return decryptAll(messages, t.mailboxKey, "mailbox");
}
export async function sendAsSanta(t: SantaThread, text: string) {
  await anonymous({
    action: "send",
    receiverId: t.receiverId,
    token: t.token,
    message: await encrypt(text, t.gifteePublicKey, t.gifteeMailboxPublicKey),
  });
}
