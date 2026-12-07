import {
  generateKeyPair,
  importPrivateKey,
  lockWithSecret,
  makeRecoveryCode,
  normaliseRecoveryCode,
  unlockWithSecret,
} from "@/lib/crypto/core";
import { api, ApiError } from "./api";

type LockedKeys = { publicKey: string; pinLocked: string; recoveryLocked: string };

/** First-time setup (or fresh start before the draw). Returns the recovery code to show ONCE. */
export async function setupKeys(pin: string) {
  const kp = await generateKeyPair();
  const recoveryCode = makeRecoveryCode();
  const [pinLocked, recoveryLocked] = await Promise.all([
    lockWithSecret(pin, kp.privateKeyPkcs8),
    lockWithSecret(recoveryCode, kp.privateKeyPkcs8),
  ]);
  await api("/api/me/keys", { method: "POST", json: { publicKey: kp.publicKey, pinLocked, recoveryLocked } });
  return { recoveryCode, privateKey: await importPrivateKey(kp.privateKeyPkcs8) };
}

export class WrongPinError extends Error {
  constructor(public remaining: number, public lockedUntil: string | null) {
    super(lockedUntil ? "Too many wrong tries" : "Wrong PIN");
  }
}

/** Unlock with the PIN. The PIN never leaves this device; the server only hears pass/fail. */
export async function unlockWithPin(pin: string): Promise<CryptoKey> {
  const keys = await api<LockedKeys>("/api/me/keys");
  try {
    const pkcs8 = await unlockWithSecret(pin, keys.pinLocked);
    await api("/api/me/keys", { method: "PATCH", json: { ok: true } });
    return importPrivateKey(pkcs8);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const r = await api<{ remaining: number; lockedUntil: string | null }>("/api/me/keys", {
      method: "PATCH",
      json: { ok: false },
    });
    throw new WrongPinError(r.remaining, r.lockedUntil);
  }
}

/** Use the recovery code to set a new PIN (keeps the same keypair, so nothing is lost). */
export async function recoverWithCode(code: string, newPin: string) {
  const keys = await api<LockedKeys>("/api/me/keys");
  let pkcs8: Uint8Array;
  try {
    pkcs8 = await unlockWithSecret(normaliseRecoveryCode(code), keys.recoveryLocked);
  } catch {
    throw new Error("That recovery code doesn't match. Check it and try again.");
  }
  const recoveryCode = makeRecoveryCode();
  const [pinLocked, recoveryLocked] = await Promise.all([
    lockWithSecret(newPin, pkcs8),
    lockWithSecret(recoveryCode, pkcs8),
  ]);
  await api("/api/me/keys", { method: "PUT", json: { publicKey: keys.publicKey, pinLocked, recoveryLocked } });
  return { recoveryCode, privateKey: await importPrivateKey(pkcs8) };
}
