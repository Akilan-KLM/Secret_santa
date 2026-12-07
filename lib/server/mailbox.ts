import "server-only";
import { aesDecrypt, aesEncrypt, fromB64, generateKeyPair, toB64 } from "@/lib/crypto/core";

function serverKey(): Uint8Array {
  const raw = process.env.MAILBOX_SERVER_KEY;
  if (!raw) throw new Error("MAILBOX_SERVER_KEY missing");
  const key = fromB64(raw);
  if (key.length !== 32) throw new Error("MAILBOX_SERVER_KEY must be 32 random bytes, base64-encoded");
  return key;
}

/** New mailbox keypair; private half locked with the server key until the draw. */
export async function newMailbox() {
  const kp = await generateKeyPair();
  const { iv, ct } = await aesEncrypt(serverKey(), kp.privateKeyPkcs8);
  return {
    mailbox_public_key: kp.publicKey,
    mailbox_private_key_server_locked: `${iv}.${toB64(ct)}`,
  };
}

export async function unlockMailbox(locked: string): Promise<Uint8Array> {
  const [iv, ct] = locked.split(".");
  return aesDecrypt(serverKey(), iv, fromB64(ct));
}
