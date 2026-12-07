import "server-only";
import { clerkClient } from "@clerk/nextjs/server";

export type InviteResult = { sent: number; failed: { email: string; reason: string }[] };

/** Public origin of this site for links in emails (Vercel URL in production, request origin otherwise). */
export function siteOrigin(req: Request): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  return new URL(req.url).origin;
}

/**
 * Email each person a Clerk invitation whose button opens this room's join link.
 * Never throws: email is a convenience; the WhatsApp/copy link always works too.
 */
export async function sendInvites(emails: string[], inviteToken: string, origin: string): Promise<InviteResult> {
  if (!emails.length) return { sent: 0, failed: [] };
  const client = await clerkClient();
  const redirectUrl = `${origin}/join/${inviteToken}`;
  const results = await Promise.allSettled(
    emails.map((emailAddress) =>
      client.invitations.createInvitation({ emailAddress, redirectUrl, notify: true, ignoreExisting: true, expiresInDays: 30 }),
    ),
  );
  const failed: InviteResult["failed"] = [];
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      const err = r.reason as { errors?: { longMessage?: string; message?: string }[]; message?: string };
      const reason = err?.errors?.[0]?.longMessage ?? err?.errors?.[0]?.message ?? err?.message ?? "unknown error";
      console.error("[invites] failed to send an invitation:", reason);
      failed.push({ email: emails[i], reason });
    }
  });
  return { sent: emails.length - failed.length, failed };
}

/** Show the room name in the Clerk profile button, unless the user already has a name. */
export async function setNameIfMissing(userId: string, name: string) {
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    if (!user.firstName?.trim()) await client.users.updateUser(userId, { firstName: name });
  } catch (e) {
    console.error("[invites] couldn't set the profile name:", e instanceof Error ? e.message : e);
  }
}
