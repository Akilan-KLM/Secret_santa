import { aesDecrypt, aesEncrypt } from "@/lib/crypto/core";

const MAX_SIDE = 1280;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/** Resize in the browser and re-encode as WebP (strips EXIF/location too). */
export async function resizePhoto(file: File): Promise<Uint8Array> {
  if (!ALLOWED.includes(file.type)) throw new Error("Use a JPG, PNG or WebP photo");
  if (file.size > 15_000_000) throw new Error("That photo is too big");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of [0.82, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", q));
    if (blob && blob.size < 1_400_000) return new Uint8Array(await blob.arrayBuffer());
  }
  throw new Error("Couldn't shrink that photo enough — try another one");
}

/** Encrypt with the item key and upload. Returns {path, iv}. */
export async function uploadEncryptedPhoto(roomId: string, itemKey: Uint8Array, plain: Uint8Array) {
  const { iv, ct } = await aesEncrypt(itemKey, plain);
  const res = await fetch(`/api/blob?room=${encodeURIComponent(roomId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Blob([ct as BlobPart]),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error ?? "Upload failed");
  return { path: data.path as string, iv };
}

export async function fetchBlob(path: string): Promise<Uint8Array> {
  const res = await fetch(`/api/blob?path=${encodeURIComponent(path)}`);
  if (!res.ok) throw new Error("Photo unavailable");
  return new Uint8Array(await res.arrayBuffer());
}

export async function decryptPhotoUrl(itemKey: Uint8Array, iv: string, ct: Uint8Array) {
  const plain = await aesDecrypt(itemKey, iv, ct);
  return URL.createObjectURL(new Blob([plain as BlobPart], { type: "image/webp" }));
}
