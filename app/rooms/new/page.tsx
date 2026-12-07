"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { api, type MeUser } from "@/lib/client/api";
import { BudgetFields } from "@/components/RoomManage";
import { Notice, PageTitle } from "@/components/ui";
import { checkPeople, type PersonRow } from "@/lib/validators";
import { emptyRows, PeopleRows } from "@/components/PeopleRows";

/** Tomorrow in India, as YYYY-MM-DD (default reveal date minimum). */
const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function NewRoomPage() {
  const router = useRouter();
  const { user } = useUser();
  const [myName, setMyName] = useState("");
  const [title, setTitle] = useState("");
  const [rows, setRows] = useState<PersonRow[]>(emptyRows());
  const [mode, setMode] = useState<"fixed" | "range">("fixed");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("500");
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string; next: string; sent: number; failed: { email: string; reason: string }[] } | null>(null);

  const me = myName || user?.fullName || "";
  const { people: others, errors: rowErrors } = checkPeople(rows);
  const total = others.length + (me.trim() ? 1 : 0);
  const valid = me.trim() && title.trim() && others.length >= 2 && !rowErrors.length && Number(max) > 0 && date && date >= todayIST();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const { id, invites } = await api<{ id: string; invites: { sent: number; failed: { email: string; reason: string }[] } }>("/api/rooms", {
        method: "POST",
        json: {
          title,
          myName: me.trim(),
          names: others,
          budgetMin: mode === "range" && min ? Number(min) : null,
          budgetMax: Number(max),
          budgetNote: note || null,
          revealDate: date,
        },
      });
      const { hasKeys } = await api<MeUser>("/api/me");
      setSent({ id, next: hasKeys ? `/rooms/${id}` : `/setup-pin?next=/rooms/${id}`, ...invites });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the room");
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="card mx-auto max-w-md space-y-4 p-6 text-center">
        <p className="text-5xl">📧</p>
        <h1 className="font-display text-2xl font-extrabold text-santa-ink">Room created!</h1>
        <p className="text-ink-soft">
          Invite emails sent to <b className="text-santa">{sent.sent}</b> {sent.sent === 1 ? "person" : "people"}. They click the button in the email,
          sign in with that same email and they&apos;re in. Anyone without an email was skipped. Send them the link on WhatsApp.
        </p>
        {sent.failed.length > 0 && (
          <Notice tone="error">
            Couldn&apos;t email: {sent.failed.map((f) => f.email).join(", ")}. Share the link on WhatsApp instead, or resend from the room page.
          </Notice>
        )}
        <p className="text-sm text-ink-soft">You can also share the link on WhatsApp from the room page.</p>
        <button className="btn btn-primary w-full" onClick={() => router.replace(sent.next)}>
          Continue to the room 🎄
        </button>
      </div>
    );
  }

  return (
    <>
      <PageTitle kicker="Ho ho ho!" title="Create a new room" sub="People with an email get an invite email. You'll also get a link to share on WhatsApp." />
      <form onSubmit={submit} className="card space-y-5 overflow-hidden">
        <div className="candy-stripe h-2" />
        <div className="space-y-5 px-5 pb-6 sm:px-6">
          <div>
            <label className="label" htmlFor="title">
              Room name
            </label>
            <input id="title" className="field" maxLength={80} placeholder="e.g. KLM Christmas 2026" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div>
            <label className="label" htmlFor="me">
              Your name (you&apos;re playing too)
            </label>
            <input
              id="me"
              className="field"
              maxLength={60}
              placeholder={user?.fullName ?? "Your name"}
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
            />
          </div>

          <div>
            <p className="label">Everyone else</p>
            <PeopleRows rows={rows} setRows={setRows} errors={rowErrors} />
            <p className="mt-2 text-xs text-ink-soft">
              {total} {total === 1 ? "person" : "people"} including you (at least 3). People with an email get an invite email and only that
              email can join as their name. People without one join from the WhatsApp link by picking their name.
            </p>
          </div>

          <BudgetFields mode={mode} setMode={setMode} min={min} setMin={setMin} max={max} setMax={setMax} />

          <div>
            <label className="label" htmlFor="date">
              Gift exchange date (if you haven’t drawn by then, names are drawn automatically)
            </label>
            <input id="date" type="date" min={todayIST()} className="field" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>

          <div>
            <label className="label" htmlFor="note">
              Rule note (optional)
            </label>
            <input id="note" className="field" maxLength={200} placeholder="e.g. No cash or gift cards" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          {error && <Notice tone="error">{error}</Notice>}
          <button className="btn btn-primary w-full" disabled={busy || !valid}>
            {busy ? "Creating…" : "Create room & send invites 🎄"}
          </button>
        </div>
      </form>
    </>
  );
}
