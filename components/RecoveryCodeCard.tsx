"use client";

import { useState } from "react";

export function RecoveryCodeCard({ code, onDone }: { code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="card mx-auto max-w-md overflow-hidden">
      <div className="candy-stripe h-2" />
      <div className="space-y-4 p-6">
        <div className="text-center">
          <p className="text-4xl">🗝️</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold text-santa-ink">Save your recovery code</h2>
          <p className="mt-1 text-sm text-ink-soft">
            If you ever forget your PIN, this code is the <b>only</b> way back in. Nobody else has it, not even the
            admin. Take a screenshot or write it down.
          </p>
        </div>
        <p className="select-all rounded-2xl border-2 border-dashed border-santa bg-blush px-4 py-4 text-center font-mono text-lg font-bold tracking-wider text-santa-ink">
          {code}
        </p>
        <button
          type="button"
          className="btn btn-ghost w-full"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
            } catch {
              /* clipboard blocked — user can still select the text */
            }
          }}
        >
          {copied ? "Copied ✓" : "Copy code"}
        </button>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[#c8102e]" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          <span>I&apos;ve saved my recovery code somewhere safe.</span>
        </label>
        <button className="btn btn-primary w-full" disabled={!saved} onClick={onDone}>
          Continue
        </button>
      </div>
    </div>
  );
}
