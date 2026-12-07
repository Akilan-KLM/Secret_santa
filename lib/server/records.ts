import "server-only";
import { z } from "zod";
import { HttpError } from "./auth";

const b64 = (max: number) => z.string().min(1).max(max).regex(/^[A-Za-z0-9+/=]+$/);

/** Shape of an encrypted wishlist item / profile as sent by the browser. */
export const encryptedRecordSchema = z.object({
  ciphertext: b64(20_000),
  iv: b64(32),
  key_for_owner: b64(400),
  key_for_mailbox: b64(400),
  mailbox_version: z.number().int().min(1),
});

export const encryptedItemSchema = encryptedRecordSchema.extend({
  image_path: z.string().max(200).nullable().default(null),
  image_iv: b64(32).nullable().default(null),
});

export function assertOwnPath(path: string | null, participantId: string) {
  if (path && !new RegExp(`^${participantId}/[0-9a-f-]{36}$`).test(path)) {
    throw new HttpError(400, "Invalid photo");
  }
}
