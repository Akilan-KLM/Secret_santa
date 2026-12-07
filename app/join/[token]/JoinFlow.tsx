"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SignIn, SignUp, useAuth, useClerk } from "@clerk/nextjs";
import { api, ApiError } from "@/lib/client/api";
import { Notice, PageTitle, Spinner } from "@/components/ui";

type JoinInfo = {
  roomId: string;
  title: string;
  budget: string;
  revealDate: string;
  drawn: boolean;
  alreadyMember: boolean;
  matchName: string | null;
  signedInAs: string | null;
  names: { id: string; name: string }[];
};

const fmtDate = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * Invite link page. Names are locked to emails: you sign in (or up) with the email the room creator
 * added for you, and you join as the name reserved for it. No name picking.
 */
export function JoinFlow({ token }: { token: string }) {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useAuth();
  const { signOut } = useClerk();
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [picked, setPicked] = useState("");

  useEffect(() => {
    if (!isLoaded) return;
    api<JoinInfo>(`/api/join/${encodeURIComponent(token)}`)
      .then((i) => {
        // Already in this room? Go straight there (giftee if drawn).
        if (i.alreadyMember) router.replace(i.drawn ? `/rooms/${i.roomId}/giftee` : `/rooms/${i.roomId}`);
        else setInfo(i);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't open this invite"));
  }, [token, isLoaded, isSignedIn, router]);

  const claimUrl = `/join/${encodeURIComponent(token)}/claim`;
  const backHere = `/join/${encodeURIComponent(token)}`;

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!info || !isLoaded) return <Spinner label="Opening your invite…" />;

  const header = (
    <div className="text-center">
      <p className="text-5xl">🎅</p>
      <p className="mt-2 font-festive text-2xl text-santa">{info.drawn ? "Names have been drawn! 🎲" : "You're invited!"}</p>
      <h1 className="font-display text-3xl font-extrabold text-santa-ink">{info.title}</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Budget <b className="text-santa">{info.budget}</b> · Gift exchange on <b>{fmtDate(info.revealDate)}</b>
      </p>
    </div>
  );

  if (isSignedIn) {
    const switchAccount = (
      <button className="btn btn-ghost w-full" onClick={() => signOut({ redirectUrl: backHere })}>
        Use another email
      </button>
    );
    if (info.drawn) {
      return (
        <div className="card space-y-4 p-6">
          {header}
          <Notice tone="error">
            Names were drawn and {info.signedInAs ?? "this account"} wasn&apos;t part of this room. If you joined with another email, sign in with that one.
          </Notice>
          {switchAccount}
        </div>
      );
    }
    return (
      <div className="card overflow-hidden">
        <div className="candy-stripe h-3" />
        <div className="space-y-5 p-6 sm:p-8">
          {header}
          {info.matchName ? (
            <>
              <p className="text-center text-lg">
                You&apos;ll join as <b className="text-santa">{info.matchName}</b>
              </p>
              <button className="btn btn-primary w-full" onClick={() => router.push(claimUrl)}>
                Join the room 🎄
              </button>
            </>
          ) : info.names.length > 0 ? (
            <>
              <div>
                <label className="label" htmlFor="name">
                  Select your name
                </label>
                <select id="name" className="field" value={picked} onChange={(e) => setPicked(e.target.value)}>
                  <option value="">— Choose your name —</option>
                  {info.names.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-ink-soft">
                  Don&apos;t see your name? It may be reserved for a different email. Sign in with the email the room creator added for you.
                </p>
              </div>
              <button className="btn btn-primary w-full" disabled={!picked} onClick={() => router.push(`${claimUrl}?pid=${picked}`)}>
                Join the room 🎄
              </button>
            </>
          ) : (
            <Notice tone="error">
              <b>{info.signedInAs}</b> isn&apos;t on this room&apos;s list. Sign in with the email the room creator added for you, or ask them to add this one.
            </Notice>
          )}
          {switchAccount}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card p-6">{header}</div>
      <PageTitle
        kicker={info.drawn ? "Sign in to see who you're gifting" : mode === "signup" ? "First time here?" : "Welcome back"}
        title={mode === "signup" && !info.drawn ? "Create your account" : "Sign in"}
        sub="If you got an invite email, use that same email. Otherwise use any email and pick your name next. We'll send you a code."
      />
      <div className="flex justify-center">
        {mode === "signup" && !info.drawn ? (
          <SignUp routing="hash" forceRedirectUrl={claimUrl} signInForceRedirectUrl={claimUrl} />
        ) : (
          <SignIn routing="hash" forceRedirectUrl={info.drawn ? backHere : claimUrl} signUpForceRedirectUrl={claimUrl} />
        )}
      </div>
      {!info.drawn && (
        <button
          className="mx-auto block text-sm font-semibold text-santa underline"
          onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
        >
          {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
        </button>
      )}
    </div>
  );
}
