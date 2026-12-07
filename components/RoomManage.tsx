"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type RoomInfo } from "@/lib/client/api";
import { checkPeople, type Person as NewPerson, type PersonRow } from "@/lib/validators";
import { emptyRows, PeopleRows } from "./PeopleRows";
import { Notice } from "./ui";

type Person = {
  id: string;
  name: string;
  joined: boolean;
  pinSet: boolean;
  wishlistDone: boolean;
  itemCount: number;
  inDraw: boolean;
  email: string | null;
  isMe: boolean;
};
type Manage = { participants: Person[]; exclusions: { a: string; b: string }[] };

/** Room creator's tools. Statuses only — never pairs (the server doesn't have them). */
export function RoomManage({ info, reload }: { info: RoomInfo; reload: () => Promise<void> }) {
  const router = useRouter();
  const roomId = info.room.id;
  const drawn = info.room.status === "drawn";
  const [data, setData] = useState<Manage | null>(null);
  const [flash, setFlash] = useState<{ tone: "ok" | "error"; msg: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<Manage>(`/api/rooms/${roomId}/manage`));
    } catch (e) {
      setFlash({ tone: "error", msg: e instanceof Error ? e.message : "Couldn't load" });
    }
  }, [roomId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    load();
  }, [load]);

  const act = async (body: Record<string, unknown>, ok: string) => {
    setFlash(null);
    try {
      const res = await api<{ invites?: { sent: number; failed: { email: string }[] } }>(`/api/rooms/${roomId}/manage`, {
        method: "POST",
        json: body,
      });
      const inv = res?.invites;
      const extra = inv
        ? ` 📧 Invite email sent to ${inv.sent}.${inv.failed.length ? ` Couldn't email: ${inv.failed.map((f) => f.email).join(", ")}.` : ""}`
        : "";
      setFlash({ tone: inv?.failed.length ? "error" : "ok", msg: ok + extra });
      await Promise.all([load(), reload()]);
    } catch (e) {
      setFlash({ tone: "error", msg: e instanceof Error ? e.message : "Something went wrong" });
    }
  };

  const people = data?.participants ?? [];
  const ready = people.filter((p) => p.joined && p.pinSet);
  const notReady = people.filter((p) => !(p.joined && p.pinSet)).map((p) => p.name);

  return (
    <div className="space-y-5 border-t-2 border-dashed border-line pt-5">
      <p className="font-festive text-2xl text-santa">🎅 Your room — creator tools</p>
      {flash && <Notice tone={flash.tone}>{flash.msg}</Notice>}

      {info.room.inviteToken && (
        <InviteCard
          token={info.room.inviteToken}
          title={info.room.title}
          drawn={drawn}
          onRegenerate={() => act({ action: "newInvite" }, "New invite link created. The old link no longer works.")}
          onEmailAll={() => act({ action: "inviteAll" }, "Done.")}
        />
      )}

      <section className="card space-y-4 p-5">
        <h2 className="font-display text-xl font-extrabold text-santa-ink">👥 People ({people.length})</h2>
        {!drawn && <AddNames onAdd={(people) => act({ action: "addNames", people }, "People added.")} />}
        <p className="text-xs text-ink-soft">A name with an email can only be joined by that email. A name without one is picked from the invite link. Use Add email / Edit email any time before they join.</p>
        <ul className="divide-y divide-line">
          {people.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="font-bold text-santa-ink">
                  {p.name} {p.isMe && <span className="text-xs font-semibold text-ink-soft">(you)</span>}
                </p>
                <p className="break-all text-xs text-ink-soft">
                  {p.email ?? "No email"} · {p.joined ? "joined" : p.email ? "invited, not joined yet" : "not joined yet (share the link)"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Status on={p.joined} label="Joined" />
                <Status on={p.pinSet} label="PIN" />
                <Status on={p.wishlistDone} label={p.itemCount ? `${p.itemCount} gifts` : "Wishlist"} />
                {!drawn && !p.joined && (
                  <>
                    {p.email && (
                      <button className="chip" onClick={() => act({ action: "resendInvite", id: p.id }, `Invite re-sent to ${p.name}.`)}>
                        📧 Resend
                      </button>
                    )}
                    <button
                      className="chip"
                      onClick={() => {
                        const email = prompt(`New email for ${p.name}`, p.email ?? "");
                        if (email && email.trim()) act({ action: "editEmail", id: p.id, email: email.trim() }, `Email updated for ${p.name}.`);
                      }}
                    >
                      {p.email ? "Edit email" : "Add email"}
                    </button>
                  </>
                )}
                {!drawn && p.joined && !p.isMe && (
                  <button
                    className="chip"
                    onClick={() =>
                      confirm(`Unclaim “${p.name}”? Their account is unlinked and their wishlist here is deleted.`) &&
                      act({ action: "unclaim", id: p.id }, `${p.name} is free to claim again.`)
                    }
                  >
                    Unclaim
                  </button>
                )}
                {!drawn && !p.isMe && (
                  <button
                    className="chip text-red-700"
                    onClick={() => confirm(`Remove “${p.name}” from this room?`) && act({ action: "removeName", id: p.id }, `${p.name} removed.`)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <ExclusionsCard
        people={people}
        exclusions={data?.exclusions ?? []}
        drawn={drawn}
        onAdd={(a, b) => act({ action: "addRule", a, b }, "Rule added.")}
        onRemove={(a, b) => act({ action: "removeRule", a, b }, "Rule removed.")}
      />

      <DrawCard
        drawn={drawn}
        revealDate={info.room.revealDate}
        readyCount={ready.length}
        notReady={notReady}
        onDraw={() => act({ action: "drawNow" }, "🎲 Names drawn! Everyone can now see their giftee.")}
        onReset={() => act({ action: "resetDraw" }, "Draw reset. Press Draw names again when ready.")}
      />

      <SettingsCard
        room={info.room}
        drawn={drawn}
        onSave={async (s) => {
          setFlash(null);
          try {
            await api(`/api/rooms/${roomId}`, { method: "PUT", json: s });
            setFlash({ tone: "ok", msg: "Room settings saved." });
            await reload();
          } catch (e) {
            setFlash({ tone: "error", msg: e instanceof Error ? e.message : "Couldn't save" });
          }
        }}
      />

      <DangerZone
        title={info.room.title}
        onDelete={async () => {
          try {
            await api(`/api/rooms/${roomId}`, { method: "DELETE" });
            router.replace("/");
          } catch (e) {
            setFlash({ tone: "error", msg: e instanceof Error ? e.message : "Couldn't delete" });
          }
        }}
      />
    </div>
  );
}

function Status({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${on ? "bg-emerald-100 text-emerald-800" : "bg-blush text-ink-soft"}`}>
      {on ? "✓" : "·"} {label}
    </span>
  );
}

function InviteCard({
  token,
  title,
  drawn,
  onRegenerate,
  onEmailAll,
}: {
  token: string;
  title: string;
  drawn: boolean;
  onRegenerate: () => void;
  onEmailAll: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- window is client-only
    setOrigin(window.location.origin);
  }, []);
  const link = `${origin}/join/${token}`;
  const message = `🎅 You're invited to "${title}" Secret Santa! Open the link, sign in and join:\n${link}`;
  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-display text-xl font-extrabold text-santa-ink">🔗 Invite link</h2>
      {drawn ? (
        <p className="text-sm text-ink-soft">Joining is closed because names are drawn. Members can still use the link to sign in.</p>
      ) : (
        <p className="text-sm text-ink-soft">
          People with an email got this by email. Share it on WhatsApp for everyone else — they sign in and pick their name.
        </p>
      )}
      <p className="break-all rounded-xl bg-blush px-3 py-2 font-mono text-sm text-santa-ink">{link}</p>
      <div className="flex flex-wrap gap-2">
        <a className="btn btn-primary" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          Share on WhatsApp
        </a>
        {!drawn && (
          <button className="btn btn-ghost" onClick={() => confirm("Email the invite again to everyone who hasn't joined?") && onEmailAll()}>
            📧 Email everyone not joined
          </button>
        )}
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
    </section>
  );
}

function AddNames({ onAdd }: { onAdd: (people: NewPerson[]) => Promise<void> }) {
  const [rows, setRows] = useState<PersonRow[]>(emptyRows(1));
  const [busy, setBusy] = useState(false);
  const { people, errors } = checkPeople(rows);
  const withEmail = people.filter((p) => p.email).length;
  return (
    <div className="space-y-2">
      <p className="label">Add more people</p>
      <PeopleRows rows={rows} setRows={setRows} errors={errors} />
      <button
        className="btn btn-primary"
        disabled={busy || people.length === 0 || errors.length > 0}
        onClick={async () => {
          setBusy(true);
          await onAdd(people);
          setRows(emptyRows(1));
          setBusy(false);
        }}
      >
        Add {people.length || ""} {people.length === 1 ? "person" : "people"}
        {withEmail > 0 && ` & email ${withEmail}`}
      </button>
    </div>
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
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "—";
  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="font-display text-xl font-extrabold text-santa-ink">🚫 Don&apos;t pair these</h2>
        <p className="text-sm text-ink-soft">e.g. couples, or a manager and their team member. They won&apos;t draw each other (either way).</p>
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
            disabled={!a || !b || a === b}
            onClick={async () => {
              await onAdd(a, b);
              setA("");
              setB("");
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

function DrawCard({
  drawn,
  revealDate,
  readyCount,
  notReady,
  onDraw,
  onReset,
}: {
  drawn: boolean;
  revealDate: string;
  readyCount: number;
  notReady: string[];
  onDraw: () => Promise<void>;
  onReset: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const go = async (fn: () => Promise<void>) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };
  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-display text-xl font-extrabold text-santa-ink">🎲 The draw</h2>
      {drawn ? (
        <>
          <p className="text-sm text-ink-soft">Names are drawn and sealed — nobody, including you, can see the pairs.</p>
          <button
            className="btn btn-ghost"
            disabled={busy}
            onClick={() =>
              confirm("Reset the draw? Everyone's current giftee is thrown away. Press Draw names again afterwards.") &&
              go(onReset)
            }
          >
            Reset draw
          </button>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-soft">
            Once everyone has joined, press <b>Draw names</b>. The shuffle is automatic, and each person sees who they&apos;re gifting as soon as
            they sign in. If you haven&apos;t drawn by {revealDate}, it runs automatically. <b>{readyCount}</b> ready now (joined + PIN set); at
            least 3 needed.
          </p>
          {notReady.length > 0 && (
            <Notice>
              ⚠️ Not ready yet (left out if the draw runs now): {notReady.join(", ")}.
            </Notice>
          )}
          <button
            className="btn btn-primary"
            disabled={busy || readyCount < 3}
            onClick={() =>
              confirm(
                notReady.length
                  ? `Draw names for the ${readyCount} people who are ready? ${notReady.length} not ready will be left out.`
                  : `Draw names for all ${readyCount} people?`,
              ) && go(onDraw)
            }
          >
            {busy ? "Drawing…" : `🎲 Draw names (${readyCount})`}
          </button>
        </>
      )}
    </section>
  );
}

function SettingsCard({ room, drawn, onSave }: { room: RoomInfo["room"]; drawn: boolean; onSave: (s: unknown) => Promise<void> }) {
  const [title, setTitle] = useState(room.title);
  const [mode, setMode] = useState<"fixed" | "range">(room.budgetMin ? "range" : "fixed");
  const [min, setMin] = useState(room.budgetMin?.toString() ?? "");
  const [max, setMax] = useState(room.budgetMax.toString());
  const [note, setNote] = useState(room.budgetNote ?? "");
  const [date, setDate] = useState(room.revealDate);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSave({
          title,
          budgetMin: mode === "range" && min ? Number(min) : null,
          budgetMax: Number(max),
          budgetNote: note || null,
          revealDate: date,
        });
        setBusy(false);
      }}
    >
      <h2 className="font-display text-xl font-extrabold text-santa-ink">⚙️ Room settings</h2>
      <div>
        <label className="label" htmlFor="rtitle">
          Room name
        </label>
        <input id="rtitle" className="field" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <fieldset disabled={drawn} className="space-y-3">
        <BudgetFields mode={mode} setMode={setMode} min={min} setMin={setMin} max={max} setMax={setMax} />
        <div>
          <label className="label" htmlFor="rdate">
            Gift exchange date{drawn && " — locked after the draw"}
          </label>
          <input id="rdate" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="rnote">
          Rule note (optional)
        </label>
        <input id="rnote" className="field" maxLength={200} placeholder="e.g. No cash or gift cards" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <button className="btn btn-primary" disabled={busy || !max || !date}>
        {busy ? "Saving…" : "Save settings"}
      </button>
    </form>
  );
}

export function BudgetFields({
  mode,
  setMode,
  min,
  setMin,
  max,
  setMax,
}: {
  mode: "fixed" | "range";
  setMode: (m: "fixed" | "range") => void;
  min: string;
  setMin: (v: string) => void;
  max: string;
  setMax: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <span className="label">Budget (₹)</span>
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
        <input aria-label="Maximum" className="field" inputMode="numeric" placeholder="e.g. 500" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} />
      </div>
    </div>
  );
}

function DangerZone({ title, onDelete }: { title: string; onDelete: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="card space-y-3 border-2 border-red-300 p-5">
      <h2 className="font-display text-xl font-extrabold text-red-700">⚠️ Delete room</h2>
      <p className="text-sm text-ink-soft">
        Deletes <b>{title}</b> with every name, wishlist, photo, rule, message and draw result. <b>This can&apos;t be undone.</b>
      </p>
      {!open ? (
        <button className="btn border-2 border-red-600 bg-white text-red-700 hover:bg-red-50" onClick={() => setOpen(true)}>
          🗑️ Delete room
        </button>
      ) : (
        <div className="space-y-3 rounded-2xl bg-red-50 p-4">
          <label className="label text-red-800" htmlFor="confirm-delete">
            Type <b>DELETE</b> to confirm
          </label>
          <input id="confirm-delete" className="field" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" />
          <div className="flex gap-2">
            <button
              className="btn flex-1 bg-red-700 text-white hover:bg-red-800"
              disabled={busy || typed !== "DELETE"}
              onClick={async () => {
                setBusy(true);
                await onDelete();
                setBusy(false);
              }}
            >
              {busy ? "Deleting…" : "Yes, delete this room"}
            </button>
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
