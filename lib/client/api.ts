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

export type Me = {
  game: {
    title: string;
    budgetMin: number | null;
    budgetMax: number;
    currency: string;
    budgetNote: string | null;
    exchangeDate: string | null;
    status: "open" | "drawn";
    drawnAt: string | null;
    participantCount: number;
  };
  isAdmin: boolean;
  participant: null | {
    id: string;
    name: string;
    hasKeys: boolean;
    publicKey: string | null;
    mailboxPublicKey: string;
    mailboxVersion: number;
    hasResult: boolean;
    santaMessages: number;
  };
};
