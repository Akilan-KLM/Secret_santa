"use client";

import { useCallback } from "react";
import { Chat } from "@/components/Chat";
import { useKeys } from "@/components/KeyProvider";
import { PinGate } from "@/components/PinGate";
import { Notice, PageTitle, Spinner } from "@/components/ui";
import { loadMyThread, replyToSanta } from "@/lib/client/messages";
import { useMe } from "@/lib/client/useMe";

/** Giftee side: messages from my anonymous Santa. */
export default function MessagesPage() {
  const { me, error } = useMe();
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!me) return <Spinner />;
  const p = me.participant;
  if (!p?.hasKeys || !p.publicKey) return <Notice tone="error">Join the game and set your PIN first.</Notice>;
  if (me.game.status !== "drawn") {
    return (
      <div className="card p-8 text-center">
        <p className="text-5xl">💌</p>
        <p className="mt-2 font-display text-2xl font-extrabold text-santa-ink">No Santa yet</p>
        <p className="text-ink-soft">Once names are drawn, your Secret Santa can ask you questions here.</p>
      </div>
    );
  }
  if (!p.hasResult) return <Notice tone="error">You weren&apos;t part of this draw. Please talk to the admin.</Notice>;
  return (
    <>
      <PageTitle kicker="Psst…" title="Messages from your Santa" sub="Your Secret Santa can ask you questions here. You can reply — they stay anonymous." />
      <PinGate reason="Unlock to read messages from your Santa.">
        <Thread publicKey={p.publicKey} mailboxPublicKey={p.mailboxPublicKey} />
      </PinGate>
    </>
  );
}

function Thread({ publicKey, mailboxPublicKey }: { publicKey: string; mailboxPublicKey: string }) {
  const { privateKey } = useKeys();
  const load = useCallback(() => (privateKey ? loadMyThread(privateKey) : Promise.resolve([])), [privateKey]);
  const send = useCallback((t: string) => replyToSanta(t, publicKey, mailboxPublicKey), [publicKey, mailboxPublicKey]);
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
