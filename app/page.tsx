import Link from "next/link";
import { Show } from "@clerk/nextjs";
import { Dashboard } from "@/components/Dashboard";

export default function Home() {
  return (
    <>
      <Show when="signed-out">
        <section className="card relative overflow-hidden text-center">
          <div className="candy-stripe h-3" />
          <div className="px-6 py-12 sm:px-12">
            <p className="text-6xl" aria-hidden>
              🎁
            </p>
            <p className="mt-3 font-festive text-3xl text-santa">Ho ho ho!</p>
            <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight text-santa-ink sm:text-5xl">
              KLM Secret Santa
            </h1>
            <p className="mx-auto mt-4 max-w-md text-ink-soft">
              Make a wishlist, get a secret giftee, and spread some Christmas cheer around the office. Nobody, not even
              the admin, can see who your Santa is.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link href="/sign-in" className="btn btn-primary w-full sm:w-auto">
                I&apos;ve already joined — sign in
              </Link>
            </div>
            <p className="mt-6 text-sm text-ink-soft">
              New here? Open the invite link the admin shared in the WhatsApp group.
            </p>
          </div>
          <ul className="grid gap-px border-t border-line bg-line text-left sm:grid-cols-3">
            {[
              ["📝", "Make a wishlist", "Photos, Amazon & Flipkart links, prices and sizes."],
              ["🎲", "Secret draw", "Everyone gets one giftee. Nobody gets themselves."],
              ["🔐", "Truly secret", "Locked with your PIN on your own phone."],
            ].map(([icon, t, d]) => (
              <li key={t} className="bg-white p-5">
                <p className="text-2xl">{icon}</p>
                <p className="mt-1 font-bold text-santa-ink">{t}</p>
                <p className="text-sm text-ink-soft">{d}</p>
              </li>
            ))}
          </ul>
        </section>
      </Show>
      <Show when="signed-in">
        <Dashboard />
      </Show>
    </>
  );
}
