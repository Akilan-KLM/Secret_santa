"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { api, ApiError, type MeUser } from "@/lib/client/api";
import { Notice, Spinner } from "@/components/ui";

export default function ClaimPage() {
  return (
    <Suspense fallback={<Spinner label="Joining the room…" />}>
      <Claim />
    </Suspense>
  );
}

/** Links the just-verified account to the name reserved for its email, then PIN setup (first time) or the room. */
function Claim() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const pid = useSearchParams().get("pid");
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const { roomId } = await api<{ roomId: string }>(`/api/join/${encodeURIComponent(token)}`, {
          method: "POST",
          json: pid ? { participantId: pid } : {},
        });
        const { hasKeys } = await api<MeUser>("/api/me");
        router.replace(hasKeys ? `/rooms/${roomId}` : `/setup-pin?next=/rooms/${roomId}`);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Couldn't join the room");
      }
    })();
  }, [token, router, pid]);

  if (error) {
    return (
      <div className="space-y-4">
        <Notice tone="error">{error}</Notice>
        <Link href={`/join/${token}`} className="btn btn-ghost">
          ← Back to the invite
        </Link>
      </div>
    );
  }
  return <Spinner label="Joining the room…" />;
}
