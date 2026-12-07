import { describe, expect, it } from "vitest";
import {
  decryptRecord,
  encryptRecord,
  fromB64,
  generateKeyPair,
  importPrivateKey,
  lockWithSecret,
  makeRecoveryCode,
  normaliseRecoveryCode,
  open,
  openJson,
  sealJson,
  toB64,
  unlockWithSecret,
} from "@/lib/crypto/core";

const FAST = 1000; // PBKDF2 iterations for tests only

describe("seal / open", () => {
  it("round-trips to the right key and fails for the wrong key", async () => {
    const alice = await generateKeyPair();
    const bob = await generateKeyPair();
    const sealed = await sealJson({ receiverId: "x", n: 1 }, alice.publicKey);
    expect(await openJson(sealed, await importPrivateKey(alice.privateKeyPkcs8))).toEqual({ receiverId: "x", n: 1 });
    await expect(open(sealed, await importPrivateKey(bob.privateKeyPkcs8))).rejects.toThrow();
  });
});

describe("PIN / recovery wrapping", () => {
  it("unlocks with the right secret only", async () => {
    const kp = await generateKeyPair();
    const locked = await lockWithSecret("correct horse", kp.privateKeyPkcs8, FAST);
    const back = await unlockWithSecret("correct horse", locked);
    expect(toB64(back)).toBe(toB64(kp.privateKeyPkcs8));
    await expect(unlockWithSecret("wrong horse!", locked)).rejects.toThrow();
  });

  it("recovery codes normalise regardless of case and dashes", async () => {
    const code = makeRecoveryCode();
    expect(code).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){4}$/);
    expect(normaliseRecoveryCode(code.toLowerCase().replace(/-/g, " "))).toBe(code);
  });
});

describe("wishlist record encryption", () => {
  it("owner and mailbox holder can both decrypt; nobody else can", async () => {
    const owner = await generateKeyPair();
    const mailbox = await generateKeyPair();
    const stranger = await generateKeyPair();
    const data = { title: "Earbuds", price: 499 };
    const rec = await encryptRecord(data, owner.publicKey, mailbox.publicKey);

    const kOwner = await open(rec.key_for_owner, await importPrivateKey(owner.privateKeyPkcs8));
    const kSanta = await open(rec.key_for_mailbox, await importPrivateKey(mailbox.privateKeyPkcs8));
    expect(await decryptRecord(rec, kOwner)).toEqual(data);
    expect(await decryptRecord(rec, kSanta)).toEqual(data);
    await expect(open(rec.key_for_mailbox, await importPrivateKey(stranger.privateKeyPkcs8))).rejects.toThrow();
  });

  it("base64 helpers are lossless", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    expect([...fromB64(toB64(bytes))]).toEqual([...bytes]);
  });
});
