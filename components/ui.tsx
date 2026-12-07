"use client";

import { useEffect, useState } from "react";
import { budgetLabel, type Priority, type Store } from "@/lib/validators";

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-ink-soft" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-santa border-t-transparent" />
      <span>{label}</span>
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "ok"; children: React.ReactNode }) {
  const styles = {
    info: "bg-blush text-santa-ink border-line",
    error: "bg-red-50 text-red-800 border-red-200",
    ok: "bg-emerald-50 text-emerald-900 border-emerald-200",
  }[tone];
  return <div className={`rounded-2xl border px-4 py-3 text-sm ${styles}`}>{children}</div>;
}

export function PageTitle({ kicker, title, sub }: { kicker?: string; title: string; sub?: React.ReactNode }) {
  return (
    <div className="mb-6">
      {kicker && <p className="font-festive text-2xl text-santa">{kicker}</p>}
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-santa-ink sm:text-4xl">{title}</h1>
      {sub && <p className="mt-2 text-ink-soft">{sub}</p>}
    </div>
  );
}

export function BudgetBadge({ min, max, currency }: { min: number | null; max: number; currency: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-santa px-3 py-1 text-sm font-bold text-white shadow-sm">
      <span aria-hidden>🎁</span> Budget {budgetLabel(min, max, currency)}
    </span>
  );
}

export const PRIORITY_META: Record<Priority, { icon: string; label: string; rank: number }> = {
  must: { icon: "⭐", label: "Must-have", rank: 0 },
  nice: { icon: "👍", label: "Nice to have", rank: 1 },
  surprise: { icon: "🤷", label: "Surprise me", rank: 2 },
};

export function PriorityTag({ p }: { p: Priority }) {
  const m = PRIORITY_META[p];
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blush px-2.5 py-0.5 text-xs font-bold text-santa-ink">
      {m.icon} {m.label}
    </span>
  );
}

export function StoreBadge({ store }: { store: Store | null }) {
  if (!store) return null;
  const meta = {
    amazon: { label: "Amazon", cls: "bg-[#232f3e] text-[#ff9900]" },
    flipkart: { label: "Flipkart", cls: "bg-[#2874f0] text-[#ffe11b]" },
    other: { label: "Link", cls: "bg-ink text-white" },
  }[store];
  return <span className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${meta.cls}`}>{meta.label}</span>;
}

/** Days/hours until a YYYY-MM-DD date (local midnight). */
export function Countdown({ date, label }: { date: string; label: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start the clock on mount only
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const target = new Date(`${date}T00:00:00`).getTime();
  const diff = target - now;
  if (diff <= 0) {
    return (
      <div className="text-center">
        <p className="font-festive text-3xl text-santa">It&apos;s gift day! 🎄</p>
      </div>
    );
  }
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  return (
    <div className="flex items-end justify-center gap-4 text-center">
      <div>
        <p className="font-display text-5xl font-extrabold leading-none text-santa">{days}</p>
        <p className="text-xs font-bold uppercase tracking-widest text-ink-soft">days</p>
      </div>
      <div>
        <p className="font-display text-5xl font-extrabold leading-none text-santa">{hours}</p>
        <p className="text-xs font-bold uppercase tracking-widest text-ink-soft">hours</p>
      </div>
      <p className="pb-1 text-sm text-ink-soft">{label}</p>
    </div>
  );
}
