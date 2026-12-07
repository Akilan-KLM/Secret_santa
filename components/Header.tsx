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
          <span className="font-festive text-2xl leading-none tracking-wide">KLM Secret Santa</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm font-semibold">
          <Show when="signed-in">
            <Link href="/wishlist" className="rounded-full px-3 py-2 hover:bg-white/15">
              Wishlist
            </Link>
            <Link href="/giftee" className="rounded-full px-3 py-2 hover:bg-white/15">
              Giftee
            </Link>
            <Link href="/messages" className="rounded-full px-3 py-2 hover:bg-white/15" aria-label="Messages from your Santa">
              💌
            </Link>
            <span className="ml-1 rounded-full bg-white p-0.5">
              <UserButton />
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
