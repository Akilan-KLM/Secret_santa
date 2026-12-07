export class ApiError extends Error {
  constructor(public status: number, message: string, public data?: Record<string, unknown>) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "Something went wrong", data);
  return data as T;
}

export type MeUser = { hasKeys: boolean; publicKey: string | null };

export type RoomListItem = {
  id: string;
  title: string;
  revealDate: string;
  status: "open" | "drawn";
  budgetMin: number | null;
  budgetMax: number;
  currency: string;
  isOwner: boolean;
  myName: string | null;
  total: number;
  joined: number;
};

export type RoomInfo = {
  room: {
    id: string;
    title: string;
    budgetMin: number | null;
    budgetMax: number;
    currency: string;
    budgetNote: string | null;
    revealDate: string;
    status: "open" | "drawn";
    drawnAt: string | null;
    total: number;
    joined: number;
    today: string;
    inviteToken: string | null;
  };
  isOwner: boolean;
  autoDrawProblem: string | null;
  me: {
    participantId: string;
    name: string;
    hasKeys: boolean;
    publicKey: string | null;
    mailboxPublicKey: string;
    mailboxVersion: number;
    hasResult: boolean;
    santaMessages: number;
  };
};
