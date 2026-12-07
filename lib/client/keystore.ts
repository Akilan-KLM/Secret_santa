/**
 * Optional "remember on this device": stores the unlocked personal key in IndexedDB
 * as a NON-EXTRACTABLE CryptoKey (the raw key bytes can never be read back out),
 * keyed by Clerk user id. Anyone using this browser profile while signed in as that
 * user can use it, so it's opt-in and cleared on sign-out.
 */
const DB = "klm-santa";
const STORE = "keys";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }).finally(() => db.close());
}

export async function rememberKey(userId: string, key: CryptoKey) {
  try {
    await tx("readwrite", (s) => s.put(key, userId));
  } catch {
    /* private mode / storage blocked — fine, PIN will be asked again */
  }
}

export async function recallKey(userId: string): Promise<CryptoKey | null> {
  try {
    const k = await tx<CryptoKey | undefined>("readonly", (s) => s.get(userId));
    return k instanceof CryptoKey ? k : null;
  } catch {
    return null;
  }
}

export async function forgetAllKeys() {
  try {
    await tx("readwrite", (s) => s.clear());
  } catch {
    /* ignore */
  }
}
