"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/client/messages";
import { MAX_MESSAGE } from "@/lib/client/messages";

/** Simple encrypted chat. `me` is which side this viewer is on. Polls every 20s. */
export function Chat({
  me,
  load,
  send,
  placeholder,
  emptyText,
  otherLabel,
}: {
  me: "santa" | "giftee";
  load: () => Promise<ChatMessage[]>;
  send: (text: string) => Promise<void>;
  placeholder: string;
  emptyText: string;
  otherLabel: string;
}) {
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      setMsgs(await load());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load messages");
    }
  }, [load]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load + polling
    refresh();
    const t = setInterval(refresh, 20_000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [msgs?.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await send(text);
      setText("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="max-h-96 space-y-2 overflow-y-auto rounded-2xl bg-cream p-3">
        {msgs === null && <p className="py-6 text-center text-sm text-ink-soft">Loading…</p>}
        {msgs?.length === 0 && <p className="py-6 text-center text-sm text-ink-soft">{emptyText}</p>}
        {msgs?.map((m) => {
          const mine = m.from === me;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-sm ${
                  mine ? "rounded-br-sm bg-santa text-white" : "rounded-bl-sm border border-line bg-white text-ink"
                }`}
              >
                {!mine && <p className="text-[11px] font-bold uppercase tracking-wide text-santa">{otherLabel}</p>}
                <p className="whitespace-pre-wrap break-words">{m.text}</p>
                <p className={`mt-0.5 text-[10px] ${mine ? "text-white/75" : "text-ink-soft"}`}>
                  {new Date(m.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <form onSubmit={submit} className="flex items-end gap-2">
        <textarea
          className="field min-h-11 flex-1 resize-none"
          rows={2}
          maxLength={MAX_MESSAGE}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Message"
        />
        <button className="btn btn-primary" disabled={busy || !text.trim()}>
          {busy ? "…" : "Send"}
        </button>
      </form>
      {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
    </div>
  );
}
