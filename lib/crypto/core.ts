// Isomorphic crypto (browser WebCrypto + Node's globalThis.crypto).
// ECDH P-256 sealing ("ECIES-lite") + AES-256-GCM + PBKDF2-SHA256.
// Nothing here talks to the network; callers decide what to store.

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const PBKDF2_ITERATIONS = 600_000;
const EC = { name: "ECDH", namedCurve: "P-256" } as const;

/** Copies into a fresh ArrayBuffer-backed Uint8Array (keeps WebCrypto's BufferSource types happy). */
function bytes(u: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(u.byteLength));
  out.set(u);
  return out;
}

// ------------------------------------------------------------------ base64
export function toB64(u: Uint8Array | ArrayBuffer): string {
  const arr = u instanceof Uint8Array ? u : new Uint8Array(u);
  let s = "";
  for (let i = 0; i < arr.length; i += 0x8000) {
    s += String.fromCharCode(...arr.subarray(i, i + 0x8000));
  }
  return btoa(s);
}
export function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));
}

// ------------------------------------------------------------------ AES-GCM
async function aesKey(raw: Uint8Array) {
  return subtle().importKey("raw", bytes(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function aesEncrypt(raw: Uint8Array, plain: Uint8Array) {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: "AES-GCM", iv }, await aesKey(raw), bytes(plain));
  return { iv: toB64(iv), ct: new Uint8Array(ct) };
}
export async function aesDecrypt(raw: Uint8Array, ivB64: string, ct: Uint8Array) {
  const pt = await subtle().decrypt(
    { name: "AES-GCM", iv: fromB64(ivB64) },
    await aesKey(raw),
    bytes(ct),
  );
  return new Uint8Array(pt);
}

// ------------------------------------------------------------------ ECDH keypairs
export type KeyPairB64 = { publicKey: string; privateKeyPkcs8: Uint8Array<ArrayBuffer> };

export async function generateKeyPair(): Promise<KeyPairB64> {
  const kp = (await subtle().generateKey(EC, true, ["deriveBits"])) as CryptoKeyPair;
  const pub = await subtle().exportKey("raw", kp.publicKey);
  const priv = await subtle().exportKey("pkcs8", kp.privateKey);
  return { publicKey: toB64(pub), privateKeyPkcs8: new Uint8Array(priv) };
}
export async function importPrivateKey(pkcs8: Uint8Array): Promise<CryptoKey> {
  return subtle().importKey("pkcs8", bytes(pkcs8), EC, false, ["deriveBits"]);
}
async function importPublicKey(b64: string): Promise<CryptoKey> {
  return subtle().importKey("raw", fromB64(b64), EC, false, []);
}
async function sharedAesKey(priv: CryptoKey, pub: CryptoKey): Promise<Uint8Array> {
  const bits = await subtle().deriveBits({ name: "ECDH", public: pub }, priv, 256);
  // HKDF the raw ECDH secret into an AES key
  const ikm = await subtle().importKey("raw", bits, "HKDF", false, ["deriveBits"]);
  const out = await subtle().deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(new ArrayBuffer(32)), info: enc.encode("klm-santa-seal-v1") },
    ikm,
    256,
  );
  return new Uint8Array(out);
}

/** Encrypt `plain` so only the holder of `recipientPublicKey`'s private key can read it. */
export async function seal(plain: Uint8Array, recipientPublicKey: string): Promise<string> {
  const eph = (await subtle().generateKey(EC, true, ["deriveBits"])) as CryptoKeyPair;
  const key = await sharedAesKey(eph.privateKey, await importPublicKey(recipientPublicKey));
  const { iv, ct } = await aesEncrypt(key, plain);
  const ephPub = new Uint8Array(await subtle().exportKey("raw", eph.publicKey)); // 65 bytes
  return toB64(concat(ephPub, fromB64(iv), ct));
}
export async function open(sealedB64: string, privateKey: CryptoKey): Promise<Uint8Array> {
  const all = fromB64(sealedB64);
  const ephPub = all.slice(0, 65);
  const iv = all.slice(65, 77);
  const ct = all.slice(77);
  const pub = await subtle().importKey("raw", ephPub, EC, false, []);
  const key = await sharedAesKey(privateKey, pub);
  return aesDecrypt(key, toB64(iv), ct);
}
export const sealJson = (v: unknown, pub: string) => seal(enc.encode(JSON.stringify(v)), pub);
export const openJson = async <T>(s: string, k: CryptoKey) =>
  JSON.parse(dec.decode(await open(s, k))) as T;

// ------------------------------------------------------------------ secret (PIN / recovery code) wrapping
async function passwordKey(secret: string, salt: Uint8Array, iterations: number) {
  const base = await subtle().importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle().deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations },
    base,
    256,
  );
  return new Uint8Array(bits);
}
/** Returns base64(version|iterations(4)|salt(16)|iv(12)|ct). */
export async function lockWithSecret(
  secret: string,
  plain: Uint8Array,
  iterations = PBKDF2_ITERATIONS,
): Promise<string> {
  const salt = randomBytes(16);
  const key = await passwordKey(secret, salt, iterations);
  const { iv, ct } = await aesEncrypt(key, plain);
  const iter = new Uint8Array(new ArrayBuffer(4));
  new DataView(iter.buffer).setUint32(0, iterations);
  return toB64(concat(new Uint8Array([1]), iter, salt, fromB64(iv), ct));
}
/** Throws if the secret is wrong (AES-GCM auth failure). */
export async function unlockWithSecret(secret: string, lockedB64: string): Promise<Uint8Array> {
  const all = fromB64(lockedB64);
  if (all[0] !== 1) throw new Error("unknown_lock_version");
  const iterations = new DataView(all.buffer, all.byteOffset + 1, 4).getUint32(0);
  const salt = all.slice(5, 21);
  const iv = all.slice(21, 33);
  const ct = all.slice(33);
  const key = await passwordKey(secret, salt, iterations);
  return aesDecrypt(key, toB64(iv), ct);
}

// ------------------------------------------------------------------ item (wishlist / profile) encryption
export type EncryptedRecord = {
  ciphertext: string;
  iv: string;
  key_for_owner: string;
  key_for_mailbox: string;
};

export async function encryptRecord(
  data: unknown,
  ownerPublicKey: string,
  mailboxPublicKey: string,
  existingItemKey?: Uint8Array,
): Promise<EncryptedRecord & { itemKey: Uint8Array }> {
  const itemKey = existingItemKey ?? randomBytes(32);
  const { iv, ct } = await aesEncrypt(itemKey, enc.encode(JSON.stringify(data)));
  return {
    ciphertext: toB64(ct),
    iv,
    key_for_owner: await seal(itemKey, ownerPublicKey),
    key_for_mailbox: await seal(itemKey, mailboxPublicKey),
    itemKey,
  };
}
export async function decryptRecord<T>(
  rec: { ciphertext: string; iv: string },
  itemKey: Uint8Array,
): Promise<T> {
  const pt = await aesDecrypt(itemKey, rec.iv, fromB64(rec.ciphertext));
  return JSON.parse(dec.decode(pt)) as T;
}

// ------------------------------------------------------------------ misc
/** Human-friendly recovery code: 5 groups of 4 from an unambiguous alphabet (~100 bits). */
export function makeRecoveryCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const raw = randomBytes(20);
  const chars = Array.from(raw, (b) => alphabet[b % alphabet.length]);
  return [0, 4, 8, 12, 16].map((i) => chars.slice(i, i + 4).join("")).join("-");
}
export const normaliseRecoveryCode = (s: string) =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/(.{4})(?=.)/g, "$1-");
