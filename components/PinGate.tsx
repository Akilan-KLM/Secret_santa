"use client";

import Link from "next/link";
import { useState } from "react";
import { useKeys } from "./KeyProvider";
import { unlockWithPin, WrongPinError } from "@/lib/client/keys";
import { ApiError } from "@/lib/client/api";
import { Spinner } from "./ui";

/** Renders children only once the personal key is unlocked with the Secret PIN. */
export function PinGate({ children, reason }: { children: React.ReactNode; reason: string }) {
  const { privateKey, restoring, setPrivateKey } = useKeys();
  const [pin, setPin] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (privateKey) return <>{children}</>;
  if (restoring) return <Spinner label="Unlocking…" />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setPrivateKey(await unlockWithPin(pin), remember);
      setPin("");
    } catch (err) {
      if (err instanceof WrongPinError) {
        setError(
          err.lockedUntil
            ? `Too many wrong tries. Try again after ${new Date(err.lockedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
            : `Wrong PIN. ${err.remaining} ${err.remaining === 1 ? "try" : "tries"} left before a 15-minute lock.`,
        );
      } else if (err instanceof ApiError && err.status === 423) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Couldn't unlock");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card mx-auto max-w-md overflow-hidden">
      <div className="candy-stripe h-2" />
      <form onSubmit={submit} className="space-y-4 p-6">
        <div className="text-center">
          <p className="text-4xl" aria-hidden>
            🔐
          </p>
          <h2 className="mt-2 font-display text-2xl font-extrabold text-santa-ink">Enter your Secret PIN</h2>
          <p className="mt-1 text-sm text-ink-soft">{reason}</p>
        </div>
        <input
          type="password"
          autoComplete="current-password"
          className="field text-center tracking-[0.3em]"
          placeholder="••••••••"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          autoFocus
          aria-label="Secret PIN"
        />
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 accent-[#c8102e]"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          <span>
            Remember on this device — don&apos;t ask again. <span className="text-ink-soft">Untick on a shared computer.</span>
          </span>
        </label>
        {error && <p className="text-center text-sm font-semibold text-red-700">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy || pin.length < 8}>
          {busy ? "Unlocking…" : "Unlock"}
        </button>
        <p className="text-center text-xs text-ink-soft">
          Your PIN never leaves this device. <Link href="/recover" className="font-semibold text-santa underline">Forgot it?</Link>
        </p>
      </form>
    </div>
  );
}
