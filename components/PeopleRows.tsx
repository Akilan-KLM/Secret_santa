"use client";

import type { PersonRow } from "@/lib/validators";

export const emptyRows = (n = 3): PersonRow[] => Array.from({ length: n }, () => ({ name: "", email: "" }));

/** One row per person: a Name box and a separate, optional Email box. */
export function PeopleRows({
  rows,
  setRows,
  errors,
  startAt = 1,
}: {
  rows: PersonRow[];
  setRows: (rows: PersonRow[]) => void;
  errors: string[];
  startAt?: number;
}) {
  const update = (i: number, patch: Partial<PersonRow>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[1fr_1.4fr_2.25rem] gap-2 px-1 text-xs font-bold uppercase tracking-wide text-ink-soft sm:grid">
        <span>Name</span>
        <span>Email (optional)</span>
        <span />
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_2.25rem] gap-2 rounded-2xl bg-blush/60 p-2 sm:grid-cols-[1fr_1.4fr_2.25rem] sm:bg-transparent sm:p-0">
          <input
            className="field"
            aria-label={`Name ${i + 1}`}
            maxLength={60}
            placeholder={`User ${i + startAt}`}
            value={r.name}
            onChange={(e) => update(i, { name: e.target.value })}
          />
          <input
            className="field col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto"
            aria-label={`Email ${i + 1} (optional)`}
            type="email"
            inputMode="email"
            autoComplete="off"
            maxLength={254}
            placeholder="email (optional)"
            value={r.email}
            onChange={(e) => update(i, { email: e.target.value })}
          />
          <button
            type="button"
            className="row-span-2 self-center rounded-full text-xl text-ink-soft hover:text-santa sm:row-span-1"
            aria-label={`Remove row ${i + 1}`}
            onClick={() => setRows(rows.length > 1 ? rows.filter((_, j) => j !== i) : emptyRows(1))}
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" className="chip" onClick={() => setRows([...rows, { name: "", email: "" }])}>
        ＋ Add person
      </button>
      {errors.length > 0 && (
        <ul className="space-y-0.5 text-sm text-red-700">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
