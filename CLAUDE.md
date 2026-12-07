# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands
```bash
npm run dev            # local dev server (needs .env.local — copy .env.example)
npm run build          # production build
npm run lint           # eslint
npm run typecheck      # next typegen + tsc --noEmit
npm test               # vitest (unit tests in tests/)
npx vitest run tests/draw.test.ts          # one file
npx vitest run -t "never assigns anyone"   # one test by name
```
DB schema lives in `supabase/migrations/`. Apply the files in filename order, with the Supabase CLI (`supabase db push`) or by pasting each into the dashboard SQL editor. A `PGRST205` error from the API means a migration hasn't been applied; `handle()` turns it into a 503 with that hint.

## What this is
A single-game office Secret Santa web app.
1. The admin adds names and shares one invite link on WhatsApp.
2. Each person claims a name and verifies any email with an email code through Clerk's prebuilt `<SignUp>`. There is no phone number at all: Clerk doesn't support +91 SMS, and the user chose not to collect one. The `participants.phone` column is unused.
3. They set a Secret PIN and build an encrypted wishlist.
4. After the draw, each person sees only their own giftee and that giftee's wishlist.

**Stack:** Next.js 16 App Router (`proxy.ts`, not `middleware.ts`) · Clerk v7 / Core 3 (`<Show when=…>`, not `SignedIn`) · Supabase · Tailwind v4 · Motion.

**Deliberately excluded:** emails, Clerk Organizations, multi-event support, and email-domain restrictions. Admins come from the `ADMIN_EMAILS` env var, which must list a verified Clerk email.

## Core invariant: nobody can learn the pairs
Nobody can learn who is whose Santa: not the admin, not anyone with DB access, not the server. Every change must preserve this.

**Crypto:** `lib/crypto/core.ts` is isomorphic WebCrypto: ECDH P-256 seal/open, AES-256-GCM, and PBKDF2-SHA256 (600k iterations).

**Personal keypair:**
- Created in the browser (`lib/client/keys.ts`).
- The private key is stored twice: wrapped by the PIN, and wrapped by a one-time recovery code shown once.
- The PIN and the recovery code never leave the device.
- The unlocked key lives only in React memory (`components/KeyProvider.tsx`), tagged to the Clerk user, and auto-locks after 15 minutes idle.

**Mailbox keypair (per participant):**
- Created by the server when a name is added (`lib/server/mailbox.ts`).
- The private half is AES-locked with `MAILBOX_SERVER_KEY` only until the draw.

**Wishlist items and profile:**
- Encrypted in the browser with a per-record AES key.
- That key is sealed twice: `key_for_owner` (personal public key) and `key_for_mailbox` (mailbox public key).
- Photos are resized to WebP, encrypted with the item key, and uploaded as opaque blobs (`/api/blob`).

**Draw (`app/api/admin/draw/route.ts`):**
1. Takes only **ready** participants (joined + PIN set). Everyone else is left out without a result.
2. Builds a single-cycle derangement in memory that respects the admin's exclusion rules (`lib/draw.ts` `singleCycle(ids, excluded)`: random retries, then a bounded backtracking search, else `exclusions_impossible` → 409).
3. Seals `{receiverId, receiverName, mailboxVersion, mailboxPrivateKey, santaToken}` to each giver's personal public key.
4. Calls `commit_draw(results, token_hashes, expected_round)`. In one transaction it stores the sealed results and the SHA-256 of each **receiver's** santa token (keyed by receiver only), clears messages, nulls every `mailbox_private_key_server_locked`, and flips `game.status`.

**Anonymous Santa ↔ giftee messages:**
- There is one thread per giftee (`messages.receiver_id`). The sender is never stored, only `from_role`.
- Each message key is sealed to the giftee's personal key and to their mailbox key, which the Santa holds.
- The Santa uses `POST /api/santa-thread`. It is called with `credentials: "omit"`, is public in `proxy.ts`, and must never call `auth()`. It is authorised by the santa token from the sealed result.
- The giftee uses `/api/messages` with their normal session.

**Never:**
- Persist, log or return pairs.
- Add a per-giftee fetch endpoint.
- Add features that need the server to know a pairing (notifications to a giftee's Santa, server-side "reset one person", splicing someone into or out of the loop).

**Access-pattern hiding:** `/api/everyone` returns every participant's encrypted items, and the giftee page (`lib/client/giftee.ts`) downloads every photo blob. Decryption picks out the giftee locally.

**Post-draw membership changes go through a full redraw (`DELETE /api/admin/draw`):**
- The redraw issues new mailbox keypairs and bumps `mailbox_version`.
- Owners' browsers re-wrap `key_for_mailbox` automatically on their next wishlist load (`lib/client/wishlist.ts`).
- Until an owner does that, the Santa sees those items as "pending".

**Forgotten PIN:**
1. Use the recovery code (`/recover`). This keeps the same keypair.
2. Before the draw, someone who lost both can start fresh, which deletes their wishlist.
3. After the draw, the only option is an admin redraw.

## Data access
- The browser never talks to Supabase. All access goes through route handlers that verify the Clerk session (`lib/server/auth.ts`: `requireParticipant`, `requireAdmin`, `handle` for error mapping) and use the service-role client (`lib/server/supabase.ts`, server-only).
- Every table has RLS enabled with **no policies**, and `anon`/`authenticated` are revoked, so the Data API exposes nothing.
- Name claiming is race-safe: it's a conditional update on `clerk_user_id is null`, and a unique index on email returns 409.
- The budget locks once `game.status = 'drawn'`. Item prices live inside the encrypted payload.

## Theme
Red & white Christmas.
- **Tokens:** defined in `app/globals.css` and used as Tailwind classes such as `bg-santa`, `text-santa-ink` and `bg-blush`.
- **Shared classes:** `.card`, `.btn`, `.field`, `.chip`, `.candy-stripe`.
- **Fonts:** Fraunces for display, Mountains of Christmas as `font-festive`, Inter for body text.
