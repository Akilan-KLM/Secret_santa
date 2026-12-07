import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { db, BUCKET } from "@/lib/server/supabase";
import { handle, HttpError, requireMember } from "@/lib/server/auth";

const MAX_BYTES = 1_500_000; // photos are resized + encrypted in the browser first
const UUID = /^[0-9a-f-]{36}$/;

/** Upload an already-encrypted photo blob for my wishlist in ?room=. Returns its storage path. */
export const POST = handle(async (req: NextRequest) => {
  const roomId = req.nextUrl.searchParams.get("room") ?? "";
  const { me } = await requireMember(roomId);
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.byteLength === 0) throw new HttpError(400, "Empty upload");
  if (buf.byteLength > MAX_BYTES) throw new HttpError(413, "Photo is too large");
  const path = `${me.id}/${randomUUID()}`;
  const { error } = await db().storage.from(BUCKET).upload(path, buf, { contentType: "application/octet-stream", upsert: false });
  if (error) throw error;
  return Response.json({ path });
});

/**
 * Download an encrypted blob. Any member of the photo owner's room may fetch it
 * (every member downloads every photo on the giftee page, so access patterns
 * reveal nothing); contents are ciphertext.
 */
export const GET = handle(async (req: NextRequest) => {
  const path = req.nextUrl.searchParams.get("path") ?? "";
  const [ownerId, file] = path.split("/");
  if (!UUID.test(ownerId ?? "") || !UUID.test(file ?? "")) throw new HttpError(400, "Bad path");
  const { data: owner } = await db().from("participants").select("room_id").eq("id", ownerId).maybeSingle();
  if (!owner) throw new HttpError(404, "Not found");
  await requireMember(owner.room_id);
  const { data, error } = await db().storage.from(BUCKET).download(path);
  if (error || !data) throw new HttpError(404, "Not found");
  return new Response(data, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "private, max-age=3600" } });
});
