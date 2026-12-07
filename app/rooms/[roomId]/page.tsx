"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { RoomShell } from "@/components/RoomShell";
import { RoomManage } from "@/components/RoomManage";
import { BudgetBadge, Countdown, Notice, PageTitle } from "@/components/ui";

const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export default function RoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <RoomShell roomId={roomId}>
      {(info, reload) => {
        const { room, me, isOwner, autoDrawProblem } = info;
        const drawn = room.status === "drawn";
        return (
          <div className="space-y-5">
            <PageTitle
              kicker={`Hi ${me.name.split(" ")[0]}!`}
              title={room.title}
              sub={
                <span className="flex flex-wrap items-center gap-2">
                  <BudgetBadge min={room.budgetMin} max={room.budgetMax} currency={room.currency} />
                  <span className="text-sm">
                    {room.joined}/{room.total} joined
                  </span>
                </span>
              }
            />

            {!me.hasKeys && (
              <div className="card p-6">
                <p className="font-bold text-santa-ink">One more step: set your Secret PIN 🔐</p>
                <p className="mt-1 text-sm text-ink-soft">It locks your wishlist and your giftee. You set it once for all your rooms.</p>
                <Link href={`/setup-pin?next=/rooms/${roomId}`} className="btn btn-primary mt-4">
                  Set my PIN
                </Link>
              </div>
            )}

            {drawn ? (
              <div className="card overflow-hidden">
                <div className="candy-stripe h-2" />
                <div className="flex flex-col items-center gap-3 p-6 text-center">
                  <p className="text-4xl">🎲</p>
                  <p className="font-display text-2xl font-extrabold text-santa-ink">Names have been drawn!</p>
                  {me.hasResult ? (
                    <div className="flex flex-col items-center gap-2 sm:flex-row">
                      <Link href={`/rooms/${roomId}/giftee`} className="btn btn-primary">
                        Reveal my giftee 🎁
                      </Link>
                      <Link href={`/rooms/${roomId}/messages`} className="btn btn-ghost">
                        💌 Messages from my Santa{me.santaMessages > 0 && ` (${me.santaMessages})`}
                      </Link>
                    </div>
                  ) : (
                    <p className="text-sm text-ink-soft">
                      You weren&apos;t part of this draw (you hadn&apos;t set your PIN in time). Ask the room creator to reset the draw.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="card space-y-3 p-6 text-center">
                <p className="text-sm font-bold uppercase tracking-widest text-ink-soft">Gift exchange on</p>
                <p className="font-display text-2xl font-extrabold text-santa">{fmtDate(room.revealDate)}</p>
                <Countdown date={room.revealDate} label="to go" />
                <p className="text-sm text-ink-soft">
                  Waiting for the room creator to draw names. As soon as they do, your giftee appears here. Get your wishlist ready!
                </p>
                {autoDrawProblem && <Notice tone="error">The automatic draw couldn&apos;t run: {autoDrawProblem}</Notice>}
              </div>
            )}

            {me.hasKeys && (
              <Link href={`/rooms/${roomId}/wishlist`} className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5">
                <span className="text-3xl">📝</span>
                <span>
                  <span className="block font-bold text-santa-ink">My wishlist</span>
                  <span className="text-sm text-ink-soft">Add gifts, photos, links and your sizes. Only your Santa sees it.</span>
                </span>
              </Link>
            )}

            {room.budgetNote && <Notice>📌 {room.budgetNote}</Notice>}

            {isOwner && <RoomManage info={info} reload={reload} />}
          </div>
        );
      }}
    </RoomShell>
  );
}
