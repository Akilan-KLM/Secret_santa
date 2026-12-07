"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { RoomInfo } from "@/lib/client/api";
import { useRoom } from "@/lib/client/useMe";
import { Notice, Spinner } from "./ui";

/**
 * Loads one room for the signed-in member and renders the room tabs.
 * `needKeys`: pages that need the Secret PIN send the user to set it up first.
 */
export function RoomShell({
  roomId,
  needKeys = false,
  children,
}: {
  roomId: string;
  needKeys?: boolean;
  children: (info: RoomInfo, reload: () => Promise<void>) => React.ReactNode;
}) {
  const { info, error, reload } = useRoom(roomId);
  const path = usePathname();

  if (error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">{error}</Notice>
        <Link href="/" className="btn btn-ghost">
          ← My rooms
        </Link>
      </div>
    );
  }
  if (!info) return <Spinner />;

  const base = `/rooms/${roomId}`;
  const tabs = [
    { href: base, label: "🏠 Room" },
    { href: `${base}/wishlist`, label: "📝 Wishlist" },
    { href: `${base}/giftee`, label: "🎁 Giftee" },
    { href: `${base}/messages`, label: `💌${info.me.santaMessages ? ` ${info.me.santaMessages}` : ""}` },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link href="/" className="text-sm font-semibold text-santa hover:underline">
          ← My rooms
        </Link>
        <p className="truncate text-sm font-bold text-santa-ink">{info.room.title}</p>
      </div>
      <nav className="flex gap-1 overflow-x-auto rounded-full bg-white p-1 shadow-sm ring-1 ring-line">
        {tabs.map((t) => {
          const on = path === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-center text-sm font-semibold ${on ? "bg-santa text-white" : "text-santa-ink hover:bg-blush"}`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      {needKeys && !info.me.hasKeys ? (
        <Notice>
          Set your Secret PIN first — it locks your wishlist and your giftee.{" "}
          <Link href={`/setup-pin?next=${encodeURIComponent(path)}`} className="font-semibold underline">
            Set PIN →
          </Link>
        </Notice>
      ) : (
        children(info, reload)
      )}
    </div>
  );
}
