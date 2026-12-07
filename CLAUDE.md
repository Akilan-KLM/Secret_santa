# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands
```bash
npm run dev            # local dev server (needs .env.local or .env — see .env.example)
npm run build          # production build
npm run lint           # eslint
npm run typecheck      # next typegen + tsc --noEmit
npm test               # vitest (unit tests in tests/)
npx vitest run tests/draw.test.ts          # one file
npx vitest run -t "never assigns anyone"   # one test by name
```

**Database schema:**
- Lives in `supabase/migrations/`. Apply the files in filename order, with `supabase db push` or by pasting each into the dashboard SQL editor.
- `20261208000000_rooms.sql` drops the old single-game tables and creates the rooms schema.
- A `PGRST205`/`PGRST202` error from the API means a migration is missing; `handle()` turns it into a 503 with that hint.

## What this is
A Secret Santa web app built around **rooms**. There is no global admin.
1. Any signed-in user (Clerk, email-code verification, any email domain; no phone because Clerk SMS doesn't support +91) can create a room (`/rooms/new`). They set a title, a budget, a reveal date, their own name (the creator plays too) and the other people as Name + optional Email rows (`components/PeopleRows.tsx`, `checkPeople`). A name with an email is locked to that email; a name without one can be picked by anyone with the link.
2. Everyone else gets a Clerk invitation email (`lib/server/invites.ts` `sendInvites`, `redirectUrl` = `/join/<token>`). The creator can also share the link on WhatsApp, resend, or edit a wrong email.
3. Each invitee signs in/up with that email; `POST /api/join/[token]` claims the unclaimed participant whose `email` matches one of their verified emails; if none matches, they pick from the names that have no email (`participantId`). Their Clerk `firstName` is set to the room name if empty, so the header `UserButton showName` shows it.
4. Each person sets a Secret PIN **once per user** (`user_keys`, used for all rooms) and builds a wishlist **per room**.
5. The creator presses **Draw names** once people have joined; if nobody has drawn by the exchange date (`reveal_date`), it draws automatically. After the draw, members land on their giftee as soon as they sign in.

**Stack:** Next.js 16 App Router (`proxy.ts`, not `middleware.ts`) · Clerk v7 / Core 3 (`<Show when=…>`, not `SignedIn`) · Supabase · Tailwind v4 · Motion.

**The room creator** (`rooms.owner_clerk_id`) manages only their own room through `/api/rooms/[roomId]/manage`:
- names: add, remove, unclaim
- exclusion rules
- a new invite link
- draw now, reset draw
- settings, via `PUT /api/rooms/[roomId]`
- delete the room, via `DELETE /api/rooms/[roomId]`

The UI for this is `components/RoomManage.tsx`.

## Core invariant: nobody can learn the pairs
Nobody can learn who is whose Santa: not the room creator, not anyone with DB access, not the server. Every change must preserve this.

**Crypto:** `lib/crypto/core.ts` is isomorphic WebCrypto: ECDH P-256 seal/open, AES-256-GCM, and PBKDF2-SHA256 (600k iterations).

**Personal keypair (per user):**
- Stored in `user_keys`.
- Created in the browser (`lib/client/keys.ts`) and wrapped by the PIN and by a one-time recovery code. Neither leaves the device.
- The unlocked key lives in React memory (`components/KeyProvider.tsx`). It is optionally kept in IndexedDB as a non-extractable `CryptoKey` ("remember on this device", `lib/client/keystore.ts`), which is cleared on sign-out.

**Mailbox keypair (per participant, i.e. per person per room):**
- Created by the server (`lib/server/mailbox.ts`).
- The private half is AES-locked with `MAILBOX_SERVER_KEY` only until that room's draw.

**Wishlist items, profile, photos and messages:**
- Encrypted in the browser with a per-record key.
- That key is sealed to the owner's personal key and to their mailbox key.

**Draw (`lib/server/rooms.ts` `drawRoom`):**
1. Takes only **ready** members: joined, with a row in `user_keys`.
2. Builds `singleCycle(ids, excluded)` (`lib/draw.ts`) in memory.
3. Seals `{receiverId, receiverName, mailboxVersion, mailboxPrivateKey, santaToken}` to each giver's personal public key.
4. Calls `commit_room_draw(p_room, results, token_hashes, expected_round)`. In one transaction it stores the sealed results and the receiver-keyed santa-token hashes, clears the room's messages, wipes that room's server-held mailbox keys, and flips the status.

**Auto-draw:** `maybeAutoDraw` runs inside `GET /api/rooms/[roomId]` when `reveal_date <= today (IST)`. It's idempotent through the `draw_round` guard. No cron is set up, so the draw happens when the first member opens the room on or after the date.

**Anonymous messages:**
- The giftee uses `/api/rooms/[roomId]/messages` with their normal session.
- The Santa uses `POST /api/santa-thread`. It is called with `credentials: "omit"`, is public in `proxy.ts`, and must never call `auth()`. It is authorised by the santa token.

**Access-pattern hiding:** `/api/rooms/[roomId]/everyone` returns every member's encrypted items, and the giftee page (`lib/client/giftee.ts`) downloads every photo blob in the room.

**Never:**
- Persist, log or return pairs.
- Add a per-giftee fetch endpoint.
- Add features that need the server to know a pairing (notifications to a giftee's Santa, per-person re-seal, splicing someone into the loop).

**Post-draw changes go through "Reset draw" (`resetDraw`):**
- It issues new mailboxes and bumps `mailbox_version`.
- Owners' browsers re-wrap their items on the next wishlist load.

**Forgotten PIN:**
1. Use the recovery code (`/recover`).
2. Fresh start: `POST /api/me/keys` when keys already exist. It is refused if any of the user's rooms has drawn, and it wipes their wishlists in open rooms.

## Data access
- The browser never talks to Supabase. Route handlers verify the Clerk session through `lib/server/auth.ts`:
  - `requireMember(roomId)`
  - `requireOwner(roomId)`
  - `handle` for error mapping
- They use the service-role client (`lib/server/supabase.ts`, server-only).
- RLS is on for every table with **no policies**, and `anon`/`authenticated` are revoked.
- Room-scoped uniqueness: name, email and Clerk user are each unique within a room. A claim is a conditional update on `clerk_user_id is null`, and a conflict returns 409.
- `/api/blob`:
  - Upload: `?room=` plus membership. The path is `<participantId>/<uuid>`.
  - Download: allowed for any member of the photo owner's room.

## Theme
Red & white Christmas.
- **Tokens:** defined in `app/globals.css` and used as `bg-santa`, `text-santa-ink`, `bg-blush` and so on.
- **Shared classes:** `.card`, `.btn`, `.field`, `.chip`, `.candy-stripe`.
- **Fonts:** Fraunces for display, Mountains of Christmas as `font-festive`, Inter for body text.
- **Room pages** use `components/RoomShell.tsx`, which loads the room and renders the tabs.
