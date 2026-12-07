import { decryptRecord, encryptRecord, open, seal } from "@/lib/crypto/core";
import { profileSchema, wishlistItemSchema, type Profile, type WishlistItem } from "@/lib/validators";
import { api } from "./api";
import { decryptPhotoUrl, fetchBlob, resizePhoto, uploadEncryptedPhoto } from "./photos";

export type StoredItem = {
  id: string;
  ciphertext: string;
  iv: string;
  key_for_owner: string;
  key_for_mailbox: string;
  mailbox_version: number;
  image_path: string | null;
  image_iv: string | null;
};
type StoredProfile = Omit<StoredItem, "id" | "image_path" | "image_iv">;

export type MyItem = {
  id: string;
  data: WishlistItem;
  itemKey: Uint8Array;
  image_path: string | null;
  image_iv: string | null;
  photoUrl: string | null;
};

export type Owner = { roomId: string; publicKey: string; mailboxPublicKey: string; mailboxVersion: number };

export const EMPTY_PROFILE: Profile = profileSchema.parse({});

/** Load + decrypt my wishlist. Re-wraps items for a new mailbox after a redraw. */
export async function loadMyWishlist(privateKey: CryptoKey, owner: Owner) {
  const { items, profile } = await api<{ items: StoredItem[]; profile: StoredProfile | null }>(`/api/rooms/${owner.roomId}/wishlist`);

  const mine: MyItem[] = [];
  for (const it of items) {
    const itemKey = await open(it.key_for_owner, privateKey);
    const data = wishlistItemSchema.parse(await decryptRecord(it, itemKey));
    if (it.mailbox_version !== owner.mailboxVersion) {
      await api(`/api/rooms/${owner.roomId}/wishlist/${it.id}`, {
        method: "PUT",
        json: {
          ...pick(it),
          key_for_mailbox: await seal(itemKey, owner.mailboxPublicKey),
          mailbox_version: owner.mailboxVersion,
        },
      });
    }
    let photoUrl: string | null = null;
    if (it.image_path && it.image_iv) {
      try {
        photoUrl = await decryptPhotoUrl(itemKey, it.image_iv, await fetchBlob(it.image_path));
      } catch {
        photoUrl = null;
      }
    }
    mine.push({ id: it.id, data, itemKey, image_path: it.image_path, image_iv: it.image_iv, photoUrl });
  }

  let prof: Profile = EMPTY_PROFILE;
  if (profile) {
    const key = await open(profile.key_for_owner, privateKey);
    prof = profileSchema.parse(await decryptRecord(profile, key));
    if (profile.mailbox_version !== owner.mailboxVersion) await saveProfile(prof, owner);
  }
  return { items: mine, profile: prof };
}

function pick(it: StoredItem) {
  const { ciphertext, iv, key_for_owner, key_for_mailbox, mailbox_version, image_path, image_iv } = it;
  return { ciphertext, iv, key_for_owner, key_for_mailbox, mailbox_version, image_path, image_iv };
}

/** Create or update an item. `photo`: File to replace, null to remove, undefined to keep. */
export async function saveItem(owner: Owner, data: WishlistItem, existing: MyItem | null, photo: File | null | undefined) {
  const clean = wishlistItemSchema.parse(data);
  const rec = await encryptRecord(clean, owner.publicKey, owner.mailboxPublicKey, existing?.itemKey);
  let image_path = existing?.image_path ?? null;
  let image_iv = existing?.image_iv ?? null;
  if (photo === null) {
    image_path = null;
    image_iv = null;
  } else if (photo) {
    const up = await uploadEncryptedPhoto(owner.roomId, rec.itemKey, await resizePhoto(photo));
    image_path = up.path;
    image_iv = up.iv;
  }
  const body = {
    ciphertext: rec.ciphertext,
    iv: rec.iv,
    key_for_owner: rec.key_for_owner,
    key_for_mailbox: rec.key_for_mailbox,
    mailbox_version: owner.mailboxVersion,
    image_path,
    image_iv,
  };
  if (existing) await api(`/api/rooms/${owner.roomId}/wishlist/${existing.id}`, { method: "PUT", json: body });
  else await api(`/api/rooms/${owner.roomId}/wishlist`, { method: "POST", json: body });
}

export async function deleteItem(roomId: string, id: string) {
  await api(`/api/rooms/${roomId}/wishlist/${id}`, { method: "DELETE" });
}

export async function saveProfile(profile: Profile, owner: Owner) {
  const clean = profileSchema.parse(profile);
  const rec = await encryptRecord(clean, owner.publicKey, owner.mailboxPublicKey);
  const hasContent =
    clean.surpriseMe || clean.interests.length > 0 || !!clean.tshirtSize || !!clean.favColour || !!clean.dislikes || !!clean.allergies;
  await api(`/api/rooms/${owner.roomId}/wishlist`, {
    method: "PUT",
    json: {
      ciphertext: rec.ciphertext,
      iv: rec.iv,
      key_for_owner: rec.key_for_owner,
      key_for_mailbox: rec.key_for_mailbox,
      mailbox_version: owner.mailboxVersion,
      has_content: hasContent,
    },
  });
}
