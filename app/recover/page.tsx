"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useKeys } from "@/components/KeyProvider";
import { RecoveryCodeCard } from "@/components/RecoveryCodeCard";
import { Notice } from "@/components/ui";
import { recoverWithCode } from "@/lib/client/keys";
import { pinProblem } from "@/lib/validators";

export default function RecoverPage() {
  const router = useRouter();
  const { setPrivateKey } = useKeys();
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);

  if (newCode) return <RecoveryCodeCard code={newCode} onDone={() => router.replace("/")} />;
  const problem = pin ? pinProblem(pin) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await recoverWithCode(code, pin);
      setPrivateKey(r.privateKey, true);
      setNewCode(r.recoveryCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't recover");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card mx-auto max-w-md overflow-hidden">
      <div className="candy-stripe h-2" />
      <form onSubmit={submit} className="space-y-4 p-6">
        <div className="text-center">
          <p className="text-4xl">🗝️</p>
          <h1 className="font-display text-2xl font-extrabold text-santa-ink">Forgot your PIN?</h1>
          <p className="mt-1 text-sm text-ink-soft">Use the recovery code you saved when you set your PIN.</p>
        </div>
        <div>
          <label className="label" htmlFor="code">
            Recovery code
          </label>
          <input id="code" className="field font-mono uppercase" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pin">
            New Secret PIN
          </label>
          <input id="pin" type="password" autoComplete="new-password" className="field" value={pin} onChange={(e) => setPin(e.target.value)} />
          {problem && <p className="mt-1 text-sm text-red-700">{problem}</p>}
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <button className="btn btn-primary w-full" disabled={busy || code.length < 20 || !pin || !!problem}>
          {busy ? "Checking…" : "Set new PIN"}
        </button>
        <p className="text-center text-xs text-ink-soft">
          Lost the recovery code too? Before the draw you can{" "}
          <Link href="/setup-pin" className="font-semibold text-santa underline">
            start fresh
          </Link>
          . After the draw, ask the admin for a redraw.
        </p>
      </form>
    </div>
  );
}
