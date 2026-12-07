"use client";

import { useCallback } from "react";
import { useParams } from "next/navigation";
import { Chat } from "@/components/Chat";
import { useKeys } from "@/components/KeyProvider";
import { PinGate } from "@/components/PinGate";
import { RoomShell } from "@/components/RoomShell";
import { Notice, PageTitle } from "@/components/ui";
import { loadMyThread, replyToSanta } from "@/lib/client/messages";

/** Giftee side: messages from my anonymous Santa in this room. */
export default function MessagesPage() {
  const { roomId } = useParams<{ roomId: string }>();
  return (
    <RoomShell roomId={roomId} needKeys>
      {({ room, me }) => {
        if (room.status !== "drawn") {
          return (
            <div className="card p-8 text-center">
              <p className="text-5xl">💌</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-santa-ink">No Santa yet</p>
              <p className="text-ink-soft">Once names are drawn, your Secret Santa can ask you questions here.</p>
            </div>
          );
        }
        if (!me.hasResult) return <Notice tone="error">You weren&apos;t part of this draw. Ask the room creator.</Notice>;
        return (
          <>
            <PageTitle kicker="Psst…" title="Messages from your Santa" sub="Your Secret Santa can ask you questions here. You can reply — they stay anonymous." />
            <PinGate reason="Unlock to read messages from your Santa.">
              <Thread roomId={roomId} publicKey={me.publicKey!} mailboxPublicKey={me.mailboxPublicKey} />
            </PinGate>
          </>
        );
      }}
    </RoomShell>
  );
}

function Thread({ roomId, publicKey, mailboxPublicKey }: { roomId: string; publicKey: string; mailboxPublicKey: string }) {
  const { privateKey } = useKeys();
  const load = useCallback(() => (privateKey ? loadMyThread(roomId, privateKey) : Promise.resolve([])), [privateKey, roomId]);
  const send = useCallback((t: string) => replyToSanta(roomId, t, publicKey, mailboxPublicKey), [roomId, publicKey, mailboxPublicKey]);
  return (
    <section className="card p-5">
      <Chat
        me="giftee"
        load={load}
        send={send}
        placeholder="Reply to your Santa…"
        emptyText="Your Santa hasn't written yet. You can leave them a hint! 🎁"
        otherLabel="🎅 Your Santa"
      />
    </section>
  );
}
