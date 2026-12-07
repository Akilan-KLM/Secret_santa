"use client";

import { formatMoney, storeOf, type WishlistItem } from "@/lib/validators";
import { PriorityTag, StoreBadge } from "./ui";

export function ItemCard({
  data,
  photoUrl,
  budgetMax,
  currency,
  actions,
}: {
  data: WishlistItem;
  photoUrl: string | null;
  budgetMax: number;
  currency: string;
  actions?: React.ReactNode;
}) {
  const store = storeOf(data.link);
  const overBudget = data.price !== null && data.price > budgetMax;
  return (
    <article className="card flex gap-4 p-4">
      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-blush">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- decrypted blob: URL
          <img src={photoUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl">🎁</div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <PriorityTag p={data.priority} />
          <StoreBadge store={store} />
        </div>
        <h3 className="break-words font-bold text-santa-ink">{data.title}</h3>
        {data.note && <p className="break-words text-sm text-ink-soft">{data.note}</p>}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {data.price !== null && (
            <span className={`font-bold ${overBudget ? "text-red-700" : "text-pine"}`}>
              {formatMoney(data.price, currency)}
              {overBudget && " · ⚠️ above budget"}
            </span>
          )}
          {data.link && (
            <a href={data.link} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-santa underline">
              Open link ↗
            </a>
          )}
        </div>
        {actions && <div className="flex gap-2 pt-1">{actions}</div>}
      </div>
    </article>
  );
}
