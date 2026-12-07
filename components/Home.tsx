"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { api, type RoomListItem } from "@/lib/client/api";
import { budgetLabel } from "@/lib/validators";
import { Notice, PageTitle, Spinner } from "./ui";

const fmtDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Pull the invite token out of a pasted link (or accept the bare token). */
function tokenFrom(input: string): string | null {
  const s = input.trim();
  const m = s.match(/\/join\/([0-9a-f]{20,100})/i) ?? s.match(/^([0-9a-f]{20,100})$/i);
  return m ? m[1].toLowerCase() : null;
}

export function Home() {
  const router = useRouter();
  const { user } = useUser();
  const [rooms, setRooms] = useState<RoomListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joinText, setJoinText] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    api<{ rooms: RoomListItem[] }>("/api/rooms")
      .then((r) => {
        setRooms(r.rooms);
        // After sign-in, jump straight to the giftee when exactly one of my rooms has been drawn
        // (once per browser session, so "My rooms" still works afterwards).
        const drawn = r.rooms.filter((x) => x.status === "drawn" && x.myName);
        if (drawn.length === 1) {
          try {
            if (!sessionStorage.getItem("klm-auto-giftee")) {
              sessionStorage.setItem("klm-auto-giftee", "1");
              router.replace(`/rooms/${drawn[0].id}/giftee`);
            }
          } catch {}
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load your rooms"));
  }, [router]);

  const first = user?.firstName || user?.primaryEmailAddress?.emailAddress?.split("@")[0] || "there";

  return (
    <div className="space-y-6">
      <PageTitle kicker={`Hi ${first}! 🎄`} title="Secret Santa" sub="Start a new room for your group, or join one with an invite link." />

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/rooms/new" className="card block overflow-hidden transition hover:-translate-y-0.5">
          <div className="candy-stripe h-2" />
          <div className="p-6">
            <p className="text-4xl">🎁</p>
            <p className="mt-2 font-display text-xl font-extrabold text-santa-ink">Create a new room</p>
            <p className="text-sm text-ink-soft">Add names and emails, set a budget and date. Everyone gets an invite email.</p>
          </div>
        </Link>

        <form
          className="card space-y-3 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            const t = tokenFrom(joinText);
            if (!t) return setJoinError("Paste the full invite link you received.");
            router.push(`/join/${t}`);
          }}
        >
          <p className="text-4xl">🔗</p>
          <p className="font-display text-xl font-extrabold text-santa-ink">Join a room</p>
          <input
            className="field"
            placeholder="Paste invite link"
            value={joinText}
            onChange={(e) => {
              setJoinText(e.target.value);
              setJoinError(null);
            }}
            aria-label="Invite link"
          />
          {joinError && <p className="text-sm font-semibold text-red-700">{joinError}</p>}
          <button className="btn btn-primary w-full" disabled={!joinText.trim()}>
            Join
          </button>
        </form>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-extrabold text-santa-ink">My rooms</h2>
        {error && <Notice tone="error">{error}</Notice>}
        {!rooms && !error && <Spinner />}
        {rooms?.length === 0 && <Notice>You&apos;re not in any room yet. Create one, or open an invite link someone sent you.</Notice>}
        {rooms?.map((r) => (
          <Link key={r.id} href={`/rooms/${r.id}`} className="card flex items-center justify-between gap-3 p-4 transition hover:-translate-y-0.5">
            <div className="min-w-0">
              <p className="truncate font-bold text-santa-ink">
                {r.title} {r.isOwner && <span className="ml-1 rounded-full bg-blush px-2 py-0.5 text-[11px] font-bold text-santa">Creator</span>}
              </p>
              <p className="text-sm text-ink-soft">
                🎁 {budgetLabel(r.budgetMin, r.budgetMax, r.currency)} · {r.joined}/{r.total} joined · exchange {fmtDate(r.revealDate)}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${r.status === "drawn" ? "bg-santa text-white" : "bg-blush text-santa-ink"}`}
            >
              {r.status === "drawn" ? "🎲 Drawn" : "Open"}
            </span>
          </Link>
        ))}
      </section>
    </div>
  );
}
