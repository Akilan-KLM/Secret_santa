import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";

export function Header() {
  return (
    <header className="relative z-20 bg-santa text-white">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-2xl" aria-hidden>
            🎅
          </span>
          <span className="font-festive text-2xl leading-none tracking-wide">Secret Santa</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm font-semibold">
          <Show when="signed-in">
            <Link href="/" className="rounded-full px-3 py-2 hover:bg-white/15">
              My rooms
            </Link>
            <Link href="/rooms/new" className="hidden rounded-full px-3 py-2 hover:bg-white/15 sm:inline-block">
              ＋ New room
            </Link>
            <span className="ml-1 rounded-full bg-white py-0.5 pl-3 pr-0.5">
              <UserButton
                showName
                appearance={{
                  elements: {
                    userButtonOuterIdentifier: { color: "var(--color-santa-ink)", fontWeight: 700 },
                  },
                }}
              />
            </span>
          </Show>
          <Show when="signed-out">
            <Link href="/sign-in" className="rounded-full bg-white px-4 py-2 text-santa-deep">
              Sign in
            </Link>
          </Show>
        </nav>
      </div>
      <div className="candy-stripe h-2" />
    </header>
  );
}
