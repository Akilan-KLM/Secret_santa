"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMe } from "@/lib/client/useMe";
import { BudgetBadge, Countdown, Notice, PageTitle, Spinner } from "./ui";

export function Dashboard() {
  const { me, error } = useMe();
  const router = useRouter();

  // After the draw, signing in lands straight on "my giftee" (once per browser session,
  // so the Home link still works afterwards).
  const autoGo = !!me && me.game.status === "drawn" && !!me.participant?.hasKeys && !!me.participant?.hasResult;
  useEffect(() => {
    if (!autoGo) return;
    try {
      if (sessionStorage.getItem("klm-auto-giftee")) return;
      sessionStorage.setItem("klm-auto-giftee", "1");
    } catch {
      /* storage blocked — still go */
    }
    router.replace("/giftee");
  }, [autoGo, router]);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!me) return <Spinner />;
  const { game, participant: p } = me;
  const drawn = game.status === "drawn";

  return (
    <div className="space-y-5">
      <PageTitle
        kicker={p ? `Hi ${p.name.split(" ")[0]}!` : "Welcome!"}
        title={game.title}
        sub={<BudgetBadge min={game.budgetMin} max={game.budgetMax} currency={game.currency} />}
      />

      {drawn ? (
        <div className="card overflow-hidden">
          <div className="candy-stripe h-2" />
          <div className="flex flex-col items-center gap-3 p-6 text-center">
            <p className="text-4xl">🎲</p>
            <p className="font-display text-2xl font-extrabold text-santa-ink">Names have been drawn!</p>
            {p?.hasResult ? (
              <div className="flex flex-col items-center gap-2 sm:flex-row">
                <Link href="/giftee" className="btn btn-primary">
                  Reveal my giftee 🎁
                </Link>
                <Link href="/messages" className="btn btn-ghost">
                  💌 Messages from my Santa{p.santaMessages > 0 && ` (${p.santaMessages})`}
                </Link>
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                You weren&apos;t part of this draw (you hadn&apos;t joined or set your PIN in time). Please talk to the admin.
              </p>
            )}
          </div>
        </div>
      ) : (
        <Notice>
          🎄 Names haven&apos;t been drawn yet — {game.participantCount} people in the game. Get your wishlist ready!
        </Notice>
      )}

      {!p && !me.isAdmin && (
        <Notice tone="error">
          Your account isn&apos;t linked to a name yet. Open the invite link from the WhatsApp group to pick your name.
        </Notice>
      )}

      {p && !p.hasKeys && (
        <div className="card p-6">
          <p className="font-bold text-santa-ink">One more step: set your Secret PIN 🔐</p>
          <p className="mt-1 text-sm text-ink-soft">It locks your wishlist and your draw result on your device.</p>
          <Link href="/setup-pin" className="btn btn-primary mt-4">
            Set my PIN
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {p?.hasKeys && (
          <Link href="/wishlist" className="card block p-5 transition hover:-translate-y-0.5">
            <p className="text-3xl">📝</p>
            <p className="mt-2 font-bold text-santa-ink">My wishlist</p>
            <p className="text-sm text-ink-soft">Add gifts, photos, links and your sizes.</p>
          </Link>
        )}
        {p?.hasKeys && drawn && p.hasResult && (
          <Link href="/giftee" className="card block p-5 transition hover:-translate-y-0.5">
            <p className="text-3xl">🎁</p>
            <p className="mt-2 font-bold text-santa-ink">My giftee</p>
            <p className="text-sm text-ink-soft">See who you&apos;re gifting and what they wished for.</p>
          </Link>
        )}
        {me.isAdmin && (
          <Link href="/admin" className="card block p-5 transition hover:-translate-y-0.5">
            <p className="text-3xl">🎅</p>
            <p className="mt-2 font-bold text-santa-ink">Admin</p>
            <p className="text-sm text-ink-soft">Names, invite link, budget and the draw.</p>
          </Link>
        )}
      </div>

      {game.exchangeDate && (
        <div className="card p-6">
          <Countdown date={game.exchangeDate} label="until gift exchange" />
          {game.budgetNote && <p className="mt-4 text-center text-sm text-ink-soft">📌 {game.budgetNote}</p>}
        </div>
      )}
    </div>
  );
}
