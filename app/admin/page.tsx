"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { BudgetBadge, Notice, PageTitle, Spinner } from "@/components/ui";

type Person = {
  id: string;
  name: string;
  joined: boolean;
  pinSet: boolean;
  wishlistDone: boolean;
  itemCount: number;
  inDraw: boolean;
  email: string | null;
  phone: string | null;
};
type Overview = {
  game: {
    title: string;
    budget_min: number | null;
    budget_max: number;
    currency: string;
    budget_note: string | null;
    exchange_date: string | null;
    invite_token: string;
    status: "open" | "drawn";
    drawn_at: string | null;
  };
  participants: Person[];
  exclusions: { a: string; b: string }[];
};

export default function AdminPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ tone: "ok" | "error"; msg: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Overview>("/api/admin/overview"));
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 ? "This page is for admins only." : "Couldn't load admin data");
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setFlash(null);
    try {
      await fn();
      setFlash({ tone: "ok", msg: ok });
      await load();
    } catch (e) {
      setFlash({ tone: "error", msg: e instanceof Error ? e.message : "Something went wrong" });
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Spinner />;
  const { game, participants, exclusions } = data;
  const notReady = participants.filter((p) => !(p.joined && p.pinSet)).map((p) => p.name);
  const drawn = game.status === "drawn";
  const joined = participants.filter((p) => p.joined).length;
  const ready = participants.filter((p) => p.joined && p.pinSet).length;
  const wish = participants.filter((p) => p.wishlistDone).length;

  return (
    <div className="space-y-6">
      <PageTitle kicker="Santa's workshop" title="Admin" sub={<BudgetBadge min={game.budget_min} max={game.budget_max} currency={game.currency} />} />
      {flash && <Notice tone={flash.tone}>{flash.msg}</Notice>}

      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          [joined, "joined"],
          [ready, "PIN set"],
          [wish, "wishlists"],
        ].map(([n, l]) => (
          <div key={l} className="card p-4">
            <p className="font-display text-3xl font-extrabold text-santa">
              {n}
              <span className="text-base text-ink-soft">/{participants.length}</span>
            </p>
            <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{l}</p>
          </div>
        ))}
      </div>

      <InviteCard token={game.invite_token} drawn={drawn} onRegenerate={() => run(() => api("/api/admin/settings", { method: "POST" }), "New invite link created. The old link no longer works.")} />

      <DrawCard
        drawn={drawn}
        drawnAt={game.drawn_at}
        readyCount={ready}
        notReady={notReady}
        onDraw={() =>
          run(
            () => api("/api/admin/draw", { method: "POST" }),
            "🎲 Names drawn! Post “Names drawn — open the app!” in the WhatsApp group.",
          )
        }
        onRedraw={() => run(() => api("/api/admin/draw", { method: "DELETE" }), "Draw reset. You can now edit the group and draw again.")}
      />

      <ExclusionsCard
        people={participants}
        exclusions={exclusions}
        drawn={drawn}
        onAdd={(a, b) => run(() => api("/api/admin/exclusions", { method: "POST", json: { a, b } }), "Rule added.")}
        onRemove={(a, b) => run(() => api("/api/admin/exclusions", { method: "DELETE", json: { a, b } }), "Rule removed.")}
      />

      <SettingsCard game={game} drawn={drawn} onSave={(s) => run(() => api("/api/admin/settings", { method: "PUT", json: s }), "Settings saved.")} />

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-xl font-extrabold text-santa-ink">👥 Participants</h2>
        {!drawn && <AddNames onAdd={(names) => run(() => api<{ added: number; skipped: number }>("/api/admin/participants", { method: "POST", json: { names } }), "Names added.")} />}
        <p className="text-xs text-ink-soft">
          Check each claimed name&apos;s email before the draw. If something looks wrong, use Unclaim and make a
          new invite link.
        </p>
        <ul className="divide-y divide-line">
          {participants.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="font-bold text-santa-ink">{p.name}</p>
                <p className="text-xs text-ink-soft">
                  {p.joined ? [p.email, p.phone].filter(Boolean).join(" · ") : "Not joined yet"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Status on={p.joined} label="Joined" />
                <Status on={p.pinSet} label="PIN" />
                <Status on={p.wishlistDone} label={p.itemCount ? `${p.itemCount} gifts` : "Wishlist"} />
                {!drawn && p.joined && (
                  <button
                    className="chip"
                    onClick={() => confirm(`Unclaim “${p.name}”? Their account is unlinked and their wishlist deleted.`) && run(() => api("/api/admin/participants", { method: "PATCH", json: { id: p.id, action: "unclaim" } }), `${p.name} is free to claim again.`)}
                  >
                    Unclaim
                  </button>
                )}
                {!drawn && (
                  <button
                    className="chip text-red-700"
                    onClick={() => confirm(`Remove “${p.name}” from the game?`) && run(() => api("/api/admin/participants", { method: "PATCH", json: { id: p.id, action: "remove" } }), `${p.name} removed.`)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
          {participants.length === 0 && <li className="py-4 text-sm text-ink-soft">No names yet — add some above.</li>}
        </ul>
      </section>

      <DangerZone
        count={participants.length}
        onDeleteAll={() =>
          run(
            () => api("/api/admin/reset", { method: "POST", json: { confirm: "DELETE" } }),
            "Everything deleted. A new invite link has been created — add names and share it again.",
          )
        }
      />
    </div>
  );
}

function DangerZone({ count, onDeleteAll }: { count: number; onDeleteAll: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="card space-y-3 border-2 border-red-300 p-5">
      <h2 className="font-display text-xl font-extrabold text-red-700">⚠️ Danger zone</h2>
      <p className="text-sm text-ink-soft">
        <b>Delete all</b> removes every name ({count}), wishlist, photo, rule, message and draw result, and makes a new
        invite link. Game settings (budget, date) are kept. <b>This can&apos;t be undone.</b>
      </p>
      {!open ? (
        <button className="btn border-2 border-red-600 bg-white text-red-700 hover:bg-red-50" onClick={() => setOpen(true)}>
          🗑️ Delete all
        </button>
      ) : (
        <div className="space-y-3 rounded-2xl bg-red-50 p-4">
          <label className="label text-red-800" htmlFor="confirm-delete">
            Type <b>DELETE</b> to confirm
          </label>
          <input
            id="confirm-delete"
            className="field"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="DELETE"
          />
          <div className="flex gap-2">
            <button
              className="btn flex-1 bg-red-700 text-white hover:bg-red-800"
              disabled={busy || typed !== "DELETE"}
              onClick={async () => {
                setBusy(true);
                await onDeleteAll();
                setBusy(false);
                setOpen(false);
                setTyped("");
              }}
            >
              {busy ? "Deleting…" : "Yes, delete everything"}
            </button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => { setOpen(false); setTyped(""); }}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Status({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${on ? "bg-emerald-100 text-emerald-800" : "bg-blush text-ink-soft"}`}>
      {on ? "✓" : "·"} {label}
    </span>
  );
}

function InviteCard({ token, drawn, onRegenerate }: { token: string; drawn: boolean; onRegenerate: () => void }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- window is client-only
    setOrigin(window.location.origin);
  }, []);
  const link = `${origin}/join/${token}`;
  const message = `🎅 KLM Secret Santa is here! Pick your name, make your wishlist and get ready for the draw:\n${link}`;
  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-display text-xl font-extrabold text-santa-ink">🔗 Invite link</h2>
      {drawn ? (
        <p className="text-sm text-ink-soft">Joining is closed because names are drawn.</p>
      ) : (
        <>
          <p className="break-all rounded-xl bg-blush px-3 py-2 font-mono text-sm text-santa-ink">{link}</p>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-primary" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              Share on WhatsApp
            </a>
            <button
              className="btn btn-ghost"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                } catch {}
              }}
            >
              {copied ? "Copied ✓" : "Copy link"}
            </button>
            <button className="btn btn-ghost" onClick={() => confirm("Create a new link? The old one will stop working.") && onRegenerate()}>
              New link
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function DrawCard({
  drawn,
  drawnAt,
  readyCount,
  notReady,
  onDraw,
  onRedraw,
}: {
  drawn: boolean;
  drawnAt: string | null;
  readyCount: number;
  notReady: string[];
  onDraw: () => Promise<void>;
  onRedraw: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const canDraw = readyCount >= 3;
  const go = async (fn: () => Promise<void>) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };
  return (
    <section className="card overflow-hidden">
      <div className="candy-stripe h-2" />
      <div className="space-y-3 p-5">
        <h2 className="font-display text-xl font-extrabold text-santa-ink">🎲 The draw</h2>
        {drawn ? (
          <>
            <p className="text-sm text-ink-soft">
              Drawn on {drawnAt ? new Date(drawnAt).toLocaleString("en-IN") : "—"}. The pairs are sealed — nobody,
              including you, can see them.
            </p>
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() =>
                confirm("Redraw? Everyone's current giftee is thrown away and you'll need to draw again. Only do this if someone must join, leave, or lost both PIN and recovery code.") &&
                go(onRedraw)
              }
            >
              Reset draw
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-soft">
              <b className="text-santa-ink">{readyCount}</b> {readyCount === 1 ? "person is" : "people are"} ready (joined + PIN
              set). Only ready people are included; you need at least 3. The draw locks the budget and closes joining.
            </p>
            {notReady.length > 0 && (
              <Notice>
                ⚠️ {notReady.length} not ready yet and will be <b>left out</b> if you draw now: {notReady.join(", ")}.
              </Notice>
            )}
            <button
              className="btn btn-primary"
              disabled={busy || !canDraw}
              onClick={() =>
                confirm(
                  notReady.length
                    ? `Draw names for ${readyCount} ready people now? ${notReady.length} not-ready people will be left out (you can Reset draw later to include them).`
                    : `Draw names for all ${readyCount} people now?`,
                ) && go(onDraw)
              }
            >
              {busy ? "Drawing…" : `Draw names (${readyCount})`}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function ExclusionsCard({
  people,
  exclusions,
  drawn,
  onAdd,
  onRemove,
}: {
  people: Person[];
  exclusions: { a: string; b: string }[];
  drawn: boolean;
  onAdd: (a: string, b: string) => Promise<void>;
  onRemove: (a: string, b: string) => Promise<void>;
}) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "—";
  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="font-display text-xl font-extrabold text-santa-ink">🚫 Don&apos;t pair these</h2>
        <p className="text-sm text-ink-soft">
          e.g. couples, or a manager and their direct report. They won&apos;t draw each other (either way).
        </p>
      </div>
      {!drawn && people.length >= 2 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select className="field" value={a} onChange={(e) => setA(e.target.value)} aria-label="First person">
            <option value="">— Person —</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="text-center font-bold text-santa">✕</span>
          <select className="field" value={b} onChange={(e) => setB(e.target.value)} aria-label="Second person">
            <option value="">— Person —</option>
            {people
              .filter((p) => p.id !== a)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
          <button
            className="btn btn-primary shrink-0"
            disabled={busy || !a || !b || a === b}
            onClick={async () => {
              setBusy(true);
              await onAdd(a, b);
              setA("");
              setB("");
              setBusy(false);
            }}
          >
            Add rule
          </button>
        </div>
      )}
      {exclusions.length === 0 ? (
        <p className="text-sm text-ink-soft">No rules — anyone can draw anyone.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {exclusions.map((x) => (
            <li key={`${x.a}|${x.b}`} className="chip">
              {name(x.a)} ✕ {name(x.b)}
              {!drawn && (
                <button className="ml-1 text-santa" aria-label="Remove rule" onClick={() => onRemove(x.a, x.b)}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SettingsCard({
  game,
  drawn,
  onSave,
}: {
  game: Overview["game"];
  drawn: boolean;
  onSave: (s: unknown) => Promise<void>;
}) {
  const [title, setTitle] = useState(game.title);
  const [mode, setMode] = useState<"fixed" | "range">(game.budget_min ? "range" : "fixed");
  const [min, setMin] = useState(game.budget_min?.toString() ?? "");
  const [max, setMax] = useState(game.budget_max.toString());
  const [note, setNote] = useState(game.budget_note ?? "");
  const [date, setDate] = useState(game.exchange_date ?? "");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    await onSave({
      title,
      budgetMin: mode === "range" && min ? Number(min) : null,
      budgetMax: Number(max),
      budgetNote: note || null,
      exchangeDate: date || null,
    });
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <h2 className="font-display text-xl font-extrabold text-santa-ink">⚙️ Game settings</h2>
      <div>
        <label className="label" htmlFor="gtitle">
          Game name
        </label>
        <input id="gtitle" className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <fieldset disabled={drawn} className="space-y-3">
        <span className="label">Budget (₹){drawn && " — locked after the draw"}</span>
        <div className="flex gap-2">
          <button type="button" className="chip" data-on={mode === "fixed"} onClick={() => setMode("fixed")}>
            Fixed amount
          </button>
          <button type="button" className="chip" data-on={mode === "range"} onClick={() => setMode("range")}>
            Range
          </button>
        </div>
        <div className="flex items-center gap-2">
          {mode === "range" && (
            <>
              <input aria-label="Minimum" className="field" inputMode="numeric" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} />
              <span>–</span>
            </>
          )}
          <input aria-label="Maximum" className="field" inputMode="numeric" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} />
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="note">
          Rule note (optional)
        </label>
        <input id="note" className="field" maxLength={200} placeholder="e.g. No cash or gift cards" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="date">
          Gift exchange date
        </label>
        <input id="date" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <button className="btn btn-primary" disabled={busy || !max}>
        {busy ? "Saving…" : "Save settings"}
      </button>
    </form>
  );
}

function AddNames({ onAdd }: { onAdd: (names: string[]) => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const names = text
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <div className="space-y-2">
      <label className="label" htmlFor="names">
        Add names (one per line, or paste a list)
      </label>
      <textarea id="names" className="field min-h-24" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Priya Sharma\nArun Kumar"} />
      <button
        className="btn btn-primary"
        disabled={busy || names.length === 0}
        onClick={async () => {
          setBusy(true);
          await onAdd(names);
          setText("");
          setBusy(false);
        }}
      >
        Add {names.length || ""} {names.length === 1 ? "name" : "names"}
      </button>
    </div>
  );
}
