"use client";

import { useState } from "react";
import { linkSchema, PRIORITIES, storeOf, type WishlistItem } from "@/lib/validators";
import { PRIORITY_META, StoreBadge } from "./ui";

export function ItemForm({
  initial,
  hasPhoto,
  budgetMax,
  onCancel,
  onSave,
}: {
  initial: WishlistItem | null;
  hasPhoto: boolean;
  budgetMax: number;
  onCancel: () => void;
  onSave: (data: WishlistItem, photo: File | null | undefined) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [link, setLink] = useState(initial?.link ?? "");
  const [price, setPrice] = useState(initial?.price?.toString() ?? "");
  const [priority, setPriority] = useState<WishlistItem["priority"]>(initial?.priority ?? "nice");
  const [photo, setPhoto] = useState<File | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkOk = linkSchema.safeParse(link).success;
  const priceNum = price === "" ? null : Number(price);
  const priceOk = priceNum === null || (Number.isInteger(priceNum) && priceNum >= 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !linkOk || !priceOk) return;
    setBusy(true);
    setError(null);
    try {
      await onSave({ title, note, link: link.trim(), price: priceNum, priority }, photo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 border-2 border-santa p-5">
      <h3 className="font-display text-xl font-extrabold text-santa-ink">{initial ? "Edit gift" : "Add a gift"}</h3>
      <div>
        <label className="label" htmlFor="title">
          What would you like?
        </label>
        <input id="title" className="field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Noise-cancelling earbuds" />
      </div>
      <div>
        <label className="label" htmlFor="link">
          Amazon / Flipkart / any link (optional)
        </label>
        <div className="flex items-center gap-2">
          <input id="link" className="field" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://amzn.in/…" />
          <StoreBadge store={linkOk ? storeOf(link) : null} />
        </div>
        {!linkOk && <p className="mt-1 text-sm text-red-700">Links must start with https://</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="price">
            Approx. price ₹ (optional)
          </label>
          <input id="price" className="field" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} />
          {priceNum !== null && priceNum > budgetMax && <p className="mt-1 text-sm font-semibold text-red-700">⚠️ Above the budget</p>}
        </div>
        <div>
          <span className="label">How much do you want it?</span>
          <div className="flex flex-wrap gap-2">
            {PRIORITIES.map((p) => (
              <button type="button" key={p} className="chip" data-on={priority === p} onClick={() => setPriority(p)}>
                {PRIORITY_META[p].icon} {PRIORITY_META[p].label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="note">
          Note for your Santa (size, colour, variant…)
        </label>
        <textarea id="note" className="field min-h-20" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="photo">
          Photo (optional)
        </label>
        <input
          id="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-blush file:px-4 file:py-2 file:font-semibold file:text-santa-deep"
          onChange={(e) => setPhoto(e.target.files?.[0] ?? undefined)}
        />
        {hasPhoto && photo === undefined && (
          <button type="button" className="mt-2 text-sm font-semibold text-santa underline" onClick={() => setPhoto(null)}>
            Remove current photo
          </button>
        )}
        {photo === null && <p className="mt-1 text-sm text-ink-soft">Photo will be removed.</p>}
        <p className="mt-1 text-xs text-ink-soft">Photos are shrunk and locked on your phone before upload.</p>
      </div>
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button className="btn btn-primary flex-1" disabled={busy || !title.trim() || !linkOk || !priceOk}>
          {busy ? "Locking & saving…" : "Save gift"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
