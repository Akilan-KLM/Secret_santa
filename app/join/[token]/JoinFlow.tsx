"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SignIn, SignUp, useAuth } from "@clerk/nextjs";
import { api, ApiError, type Me } from "@/lib/client/api";
import { Notice, PageTitle, Spinner } from "@/components/ui";

type JoinInfo = {
  drawn: boolean;
  title: string;
  budget: string;
  exchangeDate: string | null;
  names: { id: string; name: string }[];
};

/** Where an already-joined person should land when they open the invite link again. */
function homeFor(me: Me): string {
  const p = me.participant!;
  if (!p.hasKeys) return "/setup-pin";
  if (me.game.status === "drawn" && p.hasResult) return "/giftee";
  return "/wishlist";
}

export function JoinFlow({ token }: { token: string }) {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useAuth();
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState("");
  const [step, setStep] = useState<"pick" | "verify" | "signin">("pick");
  const [checkingMe, setCheckingMe] = useState(true);

  useEffect(() => {
    api<JoinInfo>(`/api/join/${encodeURIComponent(token)}`)
      .then(setInfo)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't open this invite"));
  }, [token]);

  // Already signed in and already joined? Skip the invite and go straight to giftee / wishlist.
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- nothing to check when signed out
      setCheckingMe(false);
      return;
    }
    api<Me>("/api/me")
      .then((me) => {
        if (me.participant) router.replace(homeFor(me));
        else setCheckingMe(false);
      })
      .catch(() => setCheckingMe(false));
  }, [isLoaded, isSignedIn, router]);

  const claimUrl = `/join/${encodeURIComponent(token)}/claim?pid=${picked}`;

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!info || !isLoaded || checkingMe) return <Spinner label="Opening your invite…" />;

  // After the draw the link becomes "sign in → see your giftee".
  if (info.drawn || step === "signin") {
    return (
      <div className="space-y-4">
        <PageTitle
          kicker={info.drawn ? "Names have been drawn! 🎲" : "Welcome back"}
          title={info.drawn ? "Sign in to see who you're gifting" : "Sign in"}
          sub="Use the same email you joined with. We'll send you a code."
        />
        <div className="flex justify-center">
          <SignIn routing="hash" forceRedirectUrl={info.drawn ? "/giftee" : "/"} />
        </div>
        {!info.drawn && (
          <button className="btn btn-ghost mx-auto flex" onClick={() => setStep("pick")}>
            ← I&apos;m new — pick my name
          </button>
        )}
        {info.drawn && (
          <p className="text-center text-sm text-ink-soft">
            Didn&apos;t join before the draw? Please talk to the admin.
          </p>
        )}
      </div>
    );
  };

  if (step === "verify" && picked && !isSignedIn) {
    const name = info.names.find((n) => n.id === picked)?.name;
    return (
      <div className="space-y-4">
        <PageTitle
          kicker="Step 2 of 3"
          title={`Hi ${name}! Verify it's you`}
          sub="Enter your email address. We'll send you a code to confirm it."
        />
        <div className="flex justify-center">
          <SignUp routing="hash" forceRedirectUrl={claimUrl} signInForceRedirectUrl={claimUrl} />
        </div>
        <button className="btn btn-ghost mx-auto flex" onClick={() => setStep("pick")}>
          ← That&apos;s not my name
        </button>
      </div>
    );
  }

  return (
    <div className="card overflow-hidden">
      <div className="candy-stripe h-3" />
      <div className="space-y-5 p-6 sm:p-8">
        <div className="text-center">
          <p className="text-5xl">🎅</p>
          <p className="mt-2 font-festive text-2xl text-santa">You&apos;re invited!</p>
          <h1 className="font-display text-3xl font-extrabold text-santa-ink">{info.title}</h1>
          <p className="mt-2 text-sm text-ink-soft">
            Budget <b className="text-santa">{info.budget}</b>
            {info.exchangeDate && (
              <>
                {" "}
                · Exchange on{" "}
                <b>{new Date(`${info.exchangeDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</b>
              </>
            )}
          </p>
        </div>

        {info.names.length === 0 ? (
          <div className="space-y-3">
            <Notice>Everyone has already joined! If your name is missing, ask the admin.</Notice>
            <button className="btn btn-primary w-full" onClick={() => setStep("signin")}>
              I&apos;ve joined — sign in
            </button>
          </div>
        ) : (
          <>
            <div>
              <label className="label" htmlFor="name">
                Step 1 of 3 · Select your name
              </label>
              <select id="name" className="field" value={picked} onChange={(e) => setPicked(e.target.value)}>
                <option value="">— Choose your name —</option>
                {info.names.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="btn btn-primary w-full"
              disabled={!picked}
              onClick={() => (isSignedIn ? router.push(claimUrl) : setStep("verify"))}
            >
              Continue
            </button>
            {!isSignedIn && (
              <button type="button" className="mx-auto block text-sm font-semibold text-santa underline" onClick={() => setStep("signin")}>
                Already joined? Sign in
              </button>
            )}
            <p className="text-center text-xs text-ink-soft">
              Only pick your own name. The admin can see who claimed each name (email partly hidden).
            </p>
          </>
        )}
      </div>
    </div>
  );
}
