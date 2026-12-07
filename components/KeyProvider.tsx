"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { forgetAllKeys, recallKey, rememberKey } from "@/lib/client/keystore";

/**
 * Holds the unlocked personal private key (non-extractable CryptoKey).
 * By default it lives in memory only; with "remember on this device" it is also
 * kept in IndexedDB so the user isn't asked for the PIN on every visit.
 * Tagged with the Clerk user it belongs to; cleared on sign-out.
 */
type Ctx = {
  privateKey: CryptoKey | null;
  /** true until we've checked IndexedDB for a remembered key */
  restoring: boolean;
  setPrivateKey: (k: CryptoKey | null, remember?: boolean) => void;
  forgetDevice: () => void;
};
const KeyContext = createContext<Ctx>({ privateKey: null, restoring: false, setPrivateKey: () => {}, forgetDevice: () => {} });

const IDLE_MS = 15 * 60_000;

export function KeyProvider({ children }: { children: React.ReactNode }) {
  const [held, setHeld] = useState<{ key: CryptoKey; userId: string; remembered: boolean } | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const { userId, isLoaded } = useAuth();
  const privateKey = held && userId && held.userId === userId ? held.key : null;
  const restoring = !!userId && checkedFor !== userId;

  const setPrivateKey = useCallback(
    (k: CryptoKey | null, remember = false) => {
      if (!k || !userId) return setHeld(null);
      setHeld({ key: k, userId, remembered: remember });
      if (remember) void rememberKey(userId, k);
    },
    [userId],
  );

  const forgetDevice = useCallback(() => {
    void forgetAllKeys();
    setHeld(null);
  }, []);

  // Restore a remembered key after sign-in; wipe remembered keys after sign-out.
  useEffect(() => {
    if (!isLoaded) return;
    if (!userId) {
      void forgetAllKeys();
      return;
    }
    let cancelled = false;
    recallKey(userId).then((k) => {
      if (cancelled) return;
      if (k) setHeld({ key: k, userId, remembered: true });
      setCheckedFor(userId);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, isLoaded]);

  // In-memory-only keys auto-lock after 15 minutes idle.
  const remembered = held?.remembered ?? false;
  useEffect(() => {
    if (!privateKey || remembered) return;
    let timer = setTimeout(() => setHeld(null), IDLE_MS);
    const bump = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setHeld(null), IDLE_MS);
    };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [privateKey, remembered]);

  return (
    <KeyContext.Provider value={{ privateKey, restoring, setPrivateKey, forgetDevice }}>{children}</KeyContext.Provider>
  );
}

export const useKeys = () => useContext(KeyContext);
