"use client";

import { useState } from "react";
import { unlockWithPin, WrongPinError } from "@/lib/client/keys";
import { ApiError } from "@/lib/client/api";

/**
 * Re-enter the Secret PIN to confirm it's really you (e.g. to un-hide the giftee).
 * Uses the same server-side attempt limit / 15-minute lock as unlocking.
 */
export function PinConfirm({ title, onSuccess, onCancel }: { title: string; onSuccess: () => void; onCancel: () => void }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await unlockWithPin(pin);
      setPin("");
      onSuccess();
    } catch (err) {
      if (err instanceof WrongPinError) {
        setError(
          err.lockedUntil
            ? `Too many wrong tries. Try again after ${new Date(err.lockedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`
            : `Wrong PIN. ${err.remaining} ${err.remaining === 1 ? "try" : "tries"} left.`,
        );
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Couldn't check your PIN");
      }
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-4 max-w-xs space-y-3">
      <p className="text-sm font-semibold text-santa-ink">{title}</p>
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
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" disabled={busy || pin.length < 8}>
          {busy ? "Checking…" : "Show"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
