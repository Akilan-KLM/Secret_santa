import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { db, BUCKET } from "@/lib/server/supabase";
import { handle, HttpError, requireParticipant } from "@/lib/server/auth";

const MAX_BYTES = 1_500_000; // photos are resized + encrypted in the browser first

/** Upload an already-encrypted photo blob. Returns its storage path. */
export const POST = handle(async (req: NextRequest) => {
  const me = await requireParticipant();
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.byteLength === 0) throw new HttpError(400, "Empty upload");
  if (buf.byteLength > MAX_BYTES) throw new HttpError(413, "Photo is too large");
  const path = `${me.id}/${randomUUID()}`;
  const { error } = await db()
    .storage.from(BUCKET)
    .upload(path, buf, { contentType: "application/octet-stream", upsert: false });
  if (error) throw error;
  return Response.json({ path });
});

/**
 * Download any encrypted blob. Every participant fetches every photo on the
 * giftee page, so access patterns reveal nothing; contents are ciphertext.
 */
export const GET = handle(async (req: NextRequest) => {
  await requireParticipant();
  const path = req.nextUrl.searchParams.get("path") ?? "";
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(path)) throw new HttpError(400, "Bad path");
  const { data, error } = await db().storage.from(BUCKET).download(path);
  if (error || !data) throw new HttpError(404, "Not found");
  return new Response(data, {
    headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, max-age=3600" },
  });
});
