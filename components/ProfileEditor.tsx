"use client";

import { useState } from "react";
import { INTERESTS, type Profile } from "@/lib/validators";

const SIZES = ["", "XS", "S", "M", "L", "XL", "XXL", "3XL"] as const;

export function ProfileEditor({ initial, onSave }: { initial: Profile; onSave: (p: Profile) => Promise<void> }) {
  const [p, setP] = useState<Profile>(initial);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => {
    setSaved(false);
    setP((x) => ({ ...x, [k]: v }));
  };

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onSave(p);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-5 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-extrabold text-santa-ink">🤷 Surprise me</h2>
          <p className="text-sm text-ink-soft">Don&apos;t want to list items? Pick what you&apos;re into and let your Santa choose.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={p.surpriseMe}
          onClick={() => set("surpriseMe", !p.surpriseMe)}
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${p.surpriseMe ? "bg-santa" : "bg-line"}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition ${p.surpriseMe ? "left-7" : "left-1"}`} />
        </button>
      </div>

      <div>
        <span className="label">Things I like</span>
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((i) => {
            const on = p.interests.includes(i);
            return (
              <button
                type="button"
                key={i}
                className="chip"
                data-on={on}
                onClick={() => set("interests", on ? p.interests.filter((x) => x !== i) : [...p.interests, i])}
              >
                {i}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-line pt-5">
        <h2 className="font-display text-xl font-extrabold text-santa-ink">👕 Sizes & preferences</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="size">
              T-shirt size
            </label>
            <select id="size" className="field" value={p.tshirtSize} onChange={(e) => set("tshirtSize", e.target.value as Profile["tshirtSize"])}>
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {s || "—"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="colour">
              Favourite colour
            </label>
            <input id="colour" className="field" maxLength={40} value={p.favColour} onChange={(e) => set("favColour", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="dislikes">
              Please avoid…
            </label>
            <input id="dislikes" className="field" maxLength={300} placeholder="e.g. mugs, scented stuff" value={p.dislikes} onChange={(e) => set("dislikes", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="allergies">
              Allergies / food preferences
            </label>
            <input id="allergies" className="field" maxLength={300} placeholder="e.g. nuts, vegetarian" value={p.allergies} onChange={(e) => set("allergies", e.target.value)} />
          </div>
        </div>
      </div>

      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <button className="btn btn-primary w-full sm:w-auto" onClick={save} disabled={busy}>
        {busy ? "Saving…" : saved ? "Saved ✓" : "Save preferences"}
      </button>
    </section>
  );
}
