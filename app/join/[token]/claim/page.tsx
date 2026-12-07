"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api, ApiError } from "@/lib/client/api";
import { Notice, Spinner } from "@/components/ui";

export default function ClaimPage() {
  return (
    <Suspense fallback={<Spinner label="Linking your name…" />}>
      <Claim />
    </Suspense>
  );
}

/** Links the just-verified account to the picked name, then goes to PIN setup. */
function Claim() {
  const { token } = useParams<{ token: string }>();
  const pid = useSearchParams().get("pid");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!pid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot validation
      setError("No name selected.");
      return;
    }
    api("/api/join/claim", { method: "POST", json: { token, participantId: pid } })
      .then(() => router.replace("/setup-pin"))
      .catch((e) => setError(e instanceof ApiError ? e.message : "Couldn't link your name"));
  }, [pid, token, router]);

  if (error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">{error}</Notice>
        <Link href={`/join/${token}`} className="btn btn-ghost">
          ← Back to names
        </Link>
      </div>
    );
  }
  return <Spinner label="Linking your name…" />;
}
