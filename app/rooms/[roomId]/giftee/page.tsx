"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chat } from "@/components/Chat";
import { PinConfirm } from "@/components/PinConfirm";
import { loadSantaThread, sendAsSanta } from "@/lib/client/messages";
import { useKeys } from "@/components/KeyProvider";
import { PinGate } from "@/components/PinGate";
import { GiftUnwrap } from "@/components/GiftUnwrap";
import { ItemCard } from "@/components/ItemCard";
import { BudgetBadge, Countdown, Notice, PageTitle, PRIORITY_META, Spinner } from "@/components/ui";
import { RoomShell } from "@/components/RoomShell";
import { loadGiftee, type Giftee } from "@/lib/client/giftee";
import { giftIdeasFor } from "@/lib/gift-ideas";
import { formatMoney } from "@/lib/validators";
import type { RoomInfo } from "@/lib/client/api";
import { useParams } from "next/navigation";

export default function GifteePage() {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <RoomShell roomId={roomId} needKeys>
      {({ room, me, autoDrawProblem }) => {
        if (room.status !== "drawn") {
          return (
            <div className="card space-y-4 p-8 text-center">
              <p className="text-5xl">⏳</p>
              <p className="font-display text-2xl font-extrabold text-santa-ink">Names haven&apos;t been drawn yet</p>
              <Countdown date={room.revealDate} label="until the gift exchange" />
              <p className="text-ink-soft">When the room creator presses Draw names, your giftee appears here right away (or automatically on the exchange date).</p>
              {autoDrawProblem && <Notice tone="error">The automatic draw couldn&apos;t run yet: {autoDrawProblem}</Notice>}
            </div>
          );
        }
        if (!me.hasResult) {
          return <Notice tone="error">You weren&apos;t part of this draw (you hadn&apos;t joined or set your PIN in time). Ask the room creator.</Notice>;
        }
        return (
          <>
            <PageTitle kicker="Your secret mission" title="My giftee" sub={<BudgetBadge min={room.budgetMin} max={room.budgetMax} currency={room.currency} />} />
            <PinGate reason="Unlock to reveal who you're gifting. Only you can open this.">
              <Reveal roomId={roomId} game={room} />
            </PinGate>
          </>
        );
      }}
    </RoomShell>
  );
}


function Reveal({ roomId, game }: { roomId: string; game: RoomInfo["room"] }) {
  const { privateKey } = useKeys();
  const [giftee, setGiftee] = useState<Giftee | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [withinBudget, setWithinBudget] = useState(false);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const known = useRef<Set<string> | null>(null);

  // Load now, then keep checking so items the giftee adds later appear automatically.
  useEffect(() => {
    if (!privateKey) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const g = await loadGiftee(roomId, privateKey);
        if (cancelled) return;
        const ids = new Set(g.items.map((i) => i.id));
        if (known.current) {
          const added = [...ids].filter((id) => !known.current!.has(id));
          if (added.length) setNewIds((prev) => new Set([...prev, ...added]));
        } else {
          // First load: skip the gift-box animation if this device already opened this giftee,
          // and stay hidden if the user pressed Hide last time (only the PIN un-hides it).
          try {
            if (localStorage.getItem(`klm-unwrapped-${g.id}`)) setOpened(true);
            if (localStorage.getItem(`klm-hidden-${g.id}`)) setHidden(true);
          } catch {}
        }
        known.current = ids;
        setGiftee((old) => {
          old?.items.forEach((i) => i.photoUrl && URL.revokeObjectURL(i.photoUrl));
          return g;
        });
        setLastChecked(new Date());
      } catch {
        if (!cancelled && !known.current) setError("Couldn't open your result. If names were redrawn, reload the page.");
      }
    };
    refresh();
    const timer = setInterval(refresh, 30_000);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [privateKey, roomId]);

  const [askingPin, setAskingPin] = useState(false);

  // Hide is sticky (survives reloads); only the Secret PIN un-hides.
  const hide = (id: string) => {
    setHidden(true);
    setAskingPin(false);
    try {
      localStorage.setItem(`klm-hidden-${id}`, "1");
    } catch {}
  };
  const unhide = (id: string) => {
    setHidden(false);
    setAskingPin(false);
    try {
      localStorage.removeItem(`klm-hidden-${id}`);
    } catch {}
  };

  // Keep the chat thread stable across background refreshes (same token = same thread).
  const threadToken = giftee?.thread?.token ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed on the token only
  const thread = useMemo(() => giftee?.thread ?? null, [threadToken]);
  const loadChat = useCallback(() => (thread ? loadSantaThread(thread) : Promise.resolve([])), [thread]);
  const sendChat = useCallback(
    async (t: string) => {
      if (thread) await sendAsSanta(thread, t);
    },
    [thread],
  );

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!giftee) return <Spinner label="Checking Santa's list…" />;
  if (!opened) {
    return (
      <GiftUnwrap
        onOpen={() => {
          setOpened(true);
          setHidden(false);
          try {
            localStorage.setItem(`klm-unwrapped-${giftee.id}`, "1");
          } catch {}
        }}
      />
    );
  }

  const items = giftee.items
    .filter((i) => !withinBudget || i.data.price === null || i.data.price <= game.budgetMax)
    .sort((a, b) => PRIORITY_META[a.data.priority].rank - PRIORITY_META[b.data.priority].rank);
  const p = giftee.profile;
  const showIdeas = giftee.items.length === 0 || p?.surpriseMe;
  const ideas = showIdeas ? giftIdeasFor(p?.interests ?? [], game.budgetMax, game.budgetMin) : [];

  return (
    <div className="space-y-5">
      <div className="card overflow-hidden text-center">
        <div className="candy-stripe h-3" />
        <div className="relative p-6">
          <p className="text-sm font-bold uppercase tracking-widest text-ink-soft">You are Secret Santa for</p>
          {hidden ? (
            <p className="mt-1 select-none font-display text-4xl font-extrabold tracking-widest text-santa/40" aria-label="Hidden">
              🔒 ••••••
            </p>
          ) : (
            <p className="mt-1 font-display text-4xl font-extrabold text-santa">{giftee.name}</p>
          )}
          {hidden ? (
            askingPin ? (
              <PinConfirm title="Enter your Secret PIN to show your giftee" onSuccess={() => unhide(giftee.id)} onCancel={() => setAskingPin(false)} />
            ) : (
              <button className="btn btn-primary mt-4" onClick={() => setAskingPin(true)}>
                👁 Show (needs PIN)
              </button>
            )
          ) : (
            <button className="btn btn-ghost mt-4" onClick={() => hide(giftee.id)}>
              🙈 Hide
            </button>
          )}
          <p className="mt-2 text-xs text-ink-soft">
            {hidden ? "Hidden on this device. Only your Secret PIN can show it again." : "Press Hide to keep it secret — it stays hidden until you enter your PIN. 🤫"}
          </p>
          {lastChecked && (
            <p className="mt-1 text-[11px] text-ink-soft">
              🔄 Updates automatically · last checked{" "}
              {lastChecked.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
        </div>
      </div>

      {/* Not rendered at all while hidden — nothing to peek at, even in dev tools. */}
      {!hidden && (
      <div className="space-y-5">
        {p && (p.tshirtSize || p.favColour || p.dislikes || p.allergies || p.interests.length > 0) && (
          <section className="card space-y-2 p-5">
            <h2 className="font-display text-xl font-extrabold text-santa-ink">👕 About them</h2>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {p.tshirtSize && <Row k="T-shirt size" v={p.tshirtSize} />}
              {p.favColour && <Row k="Favourite colour" v={p.favColour} />}
              {p.dislikes && <Row k="Please avoid" v={p.dislikes} />}
              {p.allergies && <Row k="Allergies / food" v={p.allergies} />}
            </dl>
            {p.interests.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {p.interests.map((i) => (
                  <span key={i} className="chip" data-on>
                    {i}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {giftee.items.length === 0 && !p?.surpriseMe && (
          <div className="card p-6 text-center">
            <p className="text-4xl">📝</p>
            <p className="mt-2 font-bold text-santa-ink">{giftee.name.split(" ")[0]} hasn&apos;t added a wishlist yet</p>
            <p className="text-sm text-ink-soft">
              Their gifts will appear here automatically as soon as they add them — no need to refresh. Meanwhile, here
              are some ideas below, or ask them anonymously.
            </p>
          </div>
        )}

        {giftee.items.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-extrabold text-santa-ink">🎁 Their wishlist</h2>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" className="h-5 w-5 accent-[#c8102e]" checked={withinBudget} onChange={(e) => setWithinBudget(e.target.checked)} />
                Within budget
              </label>
            </div>
            {items.map((it) => (
              <div key={it.id} className="relative">
                {newIds.has(it.id) && (
                  <span className="absolute -right-1 -top-2 z-10 rounded-full bg-gold px-2.5 py-0.5 text-xs font-extrabold text-white shadow">
                    ✨ New
                  </span>
                )}
                <ItemCard data={it.data} photoUrl={it.photoUrl} budgetMax={game.budgetMax} currency={game.currency} />
              </div>
            ))}
            {items.length === 0 && <Notice>No items within budget — try the gift ideas or turn the filter off.</Notice>}
          </section>
        )}

        {giftee.pendingItems > 0 && (
          <Notice>
            {giftee.pendingItems} more item(s) will appear after your giftee next opens the app (names were redrawn).
          </Notice>
        )}

        {showIdeas && (
          <section className="card p-5">
            <h2 className="font-display text-xl font-extrabold text-santa-ink">💡 Gift ideas for them</h2>
            <p className="text-sm text-ink-soft">
              {p?.surpriseMe ? "They said “Surprise me!”" : "Their wishlist is empty."} Here are ideas within the budget
              {p?.interests.length ? " that match their interests" : ""}.
            </p>
            <ul className="mt-3 divide-y divide-line">
              {ideas.map((g) => (
                <li key={g.title} className="flex items-center justify-between gap-3 py-2.5">
                  <span>{g.title}</span>
                  <span className="shrink-0 text-sm font-bold text-pine">~{formatMoney(g.approx, game.currency)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {thread && (
          <section className="card space-y-3 p-5">
            <div>
              <h2 className="font-display text-xl font-extrabold text-santa-ink">🤫 Ask them anonymously</h2>
              <p className="text-sm text-ink-soft">
                Not sure about a size or colour? Ask here. They&apos;ll only see “Your Santa”. These messages are sent
                without your login, so not even the server knows it&apos;s you.
              </p>
            </div>
            <Chat
              me="santa"
              load={loadChat}
              send={sendChat}
              placeholder="e.g. Do you prefer tea or coffee?"
              emptyText="No messages yet. Say hi! 🎅"
              otherLabel={giftee.name.split(" ")[0]}
            />
          </section>
        )}
      </div>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs font-bold uppercase tracking-wide text-ink-soft">{k}</dt>
      <dd className="font-semibold text-santa-ink">{v}</dd>
    </div>
  );
}
