"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useKeys } from "@/components/KeyProvider";
import { RecoveryCodeCard } from "@/components/RecoveryCodeCard";
import { Notice, Spinner } from "@/components/ui";
import { setupKeys } from "@/lib/client/keys";
import { useMe } from "@/lib/client/useMe";
import { pinProblem } from "@/lib/validators";

export default function SetupPinPage() {
  const router = useRouter();
  const { me, error: meError } = useMe();
  const { setPrivateKey } = useKeys();
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [freshStart, setFreshStart] = useState(false);

  if (meError) return <Notice tone="error">{meError}</Notice>;
  if (!me) return <Spinner />;
  if (!me.participant) {
    return <Notice tone="error">Open the invite link from WhatsApp and pick your name first.</Notice>;
  }
  if (recovery) return <RecoveryCodeCard code={recovery} onDone={() => router.replace("/wishlist")} />;

  const already = me.participant.hasKeys;
  if (already && !freshStart) {
    return (
      <div className="card mx-auto max-w-md space-y-4 p-6 text-center">
        <p className="text-4xl">✅</p>
        <p className="font-display text-2xl font-extrabold text-santa-ink">Your PIN is already set</p>
        <Link href="/wishlist" className="btn btn-primary w-full">
          Go to my wishlist
        </Link>
        <Link href="/recover" className="btn btn-ghost w-full">
          Forgot PIN? Use recovery code
        </Link>
        {me.game.status === "open" && (
          <button className="text-sm font-semibold text-santa underline" onClick={() => setFreshStart(true)}>
            Lost both? Start fresh (deletes your wishlist)
          </button>
        )}
      </div>
    );
  }

  const problem = pin ? pinProblem(pin) : null;
  const mismatch = pin2 && pin !== pin2;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problem || mismatch) return;
    setBusy(true);
    setError(null);
    try {
      const { recoveryCode, privateKey } = await setupKeys(pin);
      setPrivateKey(privateKey, true); // remembered on this device so the giftee shows automatically later
      setRecovery(recoveryCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your PIN");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card mx-auto max-w-md overflow-hidden">
      <div className="candy-stripe h-2" />
      <form onSubmit={submit} className="space-y-4 p-6">
        <div className="text-center">
          <p className="font-festive text-xl text-santa">Step 3 of 3</p>
          <h1 className="font-display text-2xl font-extrabold text-santa-ink">Create your Secret PIN</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Your PIN locks your wishlist and your giftee on <b>this device</b>. It&apos;s never sent to the server, so
            nobody — not even the admin — can peek.
          </p>
        </div>
        {freshStart && (
          <Notice tone="error">Starting fresh deletes your current wishlist because it can&apos;t be unlocked any more.</Notice>
        )}
        <div>
          <label className="label" htmlFor="pin">
            Secret PIN (at least 8 characters)
          </label>
          <input id="pin" type="password" autoComplete="new-password" className="field" value={pin} onChange={(e) => setPin(e.target.value)} />
          {problem && <p className="mt-1 text-sm text-red-700">{problem}</p>}
        </div>
        <div>
          <label className="label" htmlFor="pin2">
            Type it again
          </label>
          <input id="pin2" type="password" autoComplete="new-password" className="field" value={pin2} onChange={(e) => setPin2(e.target.value)} />
          {mismatch && <p className="mt-1 text-sm text-red-700">PINs don&apos;t match</p>}
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <button className="btn btn-primary w-full" disabled={busy || !pin || !!problem || pin !== pin2}>
          {busy ? "Locking things up…" : "Set my PIN 🔐"}
        </button>
      </form>
    </div>
  );
}
