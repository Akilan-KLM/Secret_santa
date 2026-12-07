"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type MeUser, type RoomInfo } from "./api";

function useLoader<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!url) return;
    try {
      setData(await api<T>(url));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load");
    }
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    reload();
  }, [reload]);
  return { data, error, reload };
}

/** User-level state (has a Secret PIN?). */
export function useMe() {
  const { data, error, reload } = useLoader<MeUser>("/api/me");
  return { me: data, error, reload };
}

/** One room as seen by a member (triggers the auto-draw on/after the reveal date). */
export function useRoom(roomId: string) {
  const { data, error, reload } = useLoader<RoomInfo>(`/api/rooms/${roomId}`);
  return { info: data, error, reload };
}
