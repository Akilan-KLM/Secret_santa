import { decryptRecord, fromB64, importPrivateKey, open, openJson } from "@/lib/crypto/core";
import { profileSchema, wishlistItemSchema, type Profile, type WishlistItem } from "@/lib/validators";
import { api } from "./api";
import { decryptPhotoUrl, fetchBlob } from "./photos";
import type { SantaThread } from "./messages";

type EveryoneItem = {
  id: string;
  participant_id: string;
  ciphertext: string;
  iv: string;
  key_for_mailbox: string;
  mailbox_version: number;
  image_path: string | null;
  image_iv: string | null;
};
type Everyone = {
  sealedResult: string;
  people: { id: string; name: string; mailboxVersion: number; publicKey: string | null; mailboxPublicKey: string }[];
  items: EveryoneItem[];
  profiles: { participant_id: string; ciphertext: string; iv: string; key_for_mailbox: string; mailbox_version: number }[];
};
type SealedResult = {
  v: 1;
  round: number;
  receiverId: string;
  receiverName: string;
  mailboxVersion: number;
  mailboxPrivateKey: string;
  santaToken?: string;
};

const blobCache = new Map<string, Uint8Array>();

export type GifteeItem = { id: string; data: WishlistItem; photoUrl: string | null };
export type Giftee = {
  id: string;
  name: string;
  items: GifteeItem[];
  profile: Profile | null;
  pendingItems: number; // items not yet re-wrapped for this mailbox (after a redraw)
  thread: SantaThread | null; // anonymous chat with the giftee
};

/**
 * Opens my sealed result with my personal key, then decrypts my giftee's wishlist
 * with the mailbox key inside it. Downloads EVERY item and photo so the server
 * can't tell which person's wishlist this device actually opened.
 */
export async function loadGiftee(roomId: string, privateKey: CryptoKey): Promise<Giftee> {
  const all = await api<Everyone>(`/api/rooms/${roomId}/everyone`);
  const result = await openJson<SealedResult>(all.sealedResult, privateKey);
  const mailboxKey = await importPrivateKey(fromB64(result.mailboxPrivateKey));

  // Fetch every encrypted photo (uniform access pattern), keep only my giftee's.
  // Paths are immutable (random uuid per upload), so cached blobs never go stale.
  const blobs = blobCache;
  const paths = all.items.map((i) => i.image_path).filter((p): p is string => !!p && !blobCache.has(p));
  await runLimited(paths, 4, async (p) => {
    try {
      blobCache.set(p, await fetchBlob(p));
    } catch {
      /* missing photo — ignore */
    }
  });

  const mine = all.items.filter((i) => i.participant_id === result.receiverId);
  const items: GifteeItem[] = [];
  let pendingItems = 0;
  for (const it of mine) {
    if (it.mailbox_version !== result.mailboxVersion) {
      pendingItems++;
      continue;
    }
    try {
      const itemKey = await open(it.key_for_mailbox, mailboxKey);
      const data = wishlistItemSchema.parse(await decryptRecord(it, itemKey));
      let photoUrl: string | null = null;
      const blob = it.image_path ? blobs.get(it.image_path) : undefined;
      if (blob && it.image_iv) photoUrl = await decryptPhotoUrl(itemKey, it.image_iv, blob);
      items.push({ id: it.id, data, photoUrl });
    } catch {
      pendingItems++;
    }
  }

  let profile: Profile | null = null;
  const prof = all.profiles.find((p) => p.participant_id === result.receiverId);
  if (prof && prof.mailbox_version === result.mailboxVersion) {
    try {
      const key = await open(prof.key_for_mailbox, mailboxKey);
      profile = profileSchema.parse(await decryptRecord(prof, key));
    } catch {
      profile = null;
    }
  }

  const current = all.people.find((p) => p.id === result.receiverId);
  const thread: SantaThread | null =
    result.santaToken && current?.publicKey
      ? {
          receiverId: result.receiverId,
          token: result.santaToken,
          mailboxKey,
          gifteePublicKey: current.publicKey,
          gifteeMailboxPublicKey: current.mailboxPublicKey,
        }
      : null;
  return { id: result.receiverId, name: current?.name ?? result.receiverName, items, profile, pendingItems, thread };
}

async function runLimited<T>(xs: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, xs.length) }, async () => {
      while (i < xs.length) await fn(xs[i++]);
    }),
  );
}
