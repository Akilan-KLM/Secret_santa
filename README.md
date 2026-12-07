# Secret_santa

A Secret Santa web app with a red-and-white Christmas theme.

1. Sign in and **create a room**: add each person (name, plus an optional email), the budget and the gift exchange date.
2. Everyone gets an **invite email** (sent by Clerk). You can also share the link on WhatsApp.
3. Each person signs in: someone with an email given joins as their name automatically (only that email can), the rest pick their name, sets a Secret PIN and builds a wishlist with photos, Amazon/Flipkart links and prices.
4. The creator presses **Draw names** (or it draws automatically on the exchange date), and everyone sees only their own giftee as soon as they sign in.

**Nobody can see who anyone's Santa is, including the room creator and anyone with database access.** Wishlists, photos and draw results are encrypted in the browser, and each person unlocks their own with their PIN.

## Features
- Invite emails via Clerk, plus a WhatsApp/copy link; names locked to emails
- Secret PIN, with a one-time recovery code and an optional "remember on this device"
- Wishlist items with priority stars, store badges, prices and an over-budget warning, plus "Surprise me" interests and a sizes/preferences card
- Draw that includes only people who are ready, with "don't pair these" exclusion rules and no self or 2-person swaps
- Giftee reveal with a gift-box animation and a Hide button that only the PIN can undo; the wishlist refreshes automatically, and gift ideas match the budget
- Anonymous Santa ↔ giftee questions
- Rooms: create a room or join one by link. The creator manages names, budget, reveal date and rules, can draw early or reset the draw, and can delete the room.

## Stack
Next.js 16 (App Router) · Clerk (email-code sign-in) · Supabase (Postgres + private Storage) · Tailwind CSS v4 · Motion · Vercel

## Setup
1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill in:
   - the Clerk keys
   - the Supabase URL and service-role key
   - `MAILBOX_SERVER_KEY` (the command to generate it is in the file)
   - optional `NEXT_PUBLIC_SITE_URL` (e.g. your Vercel domain) so invite emails link to the live site
3. In the Supabase SQL Editor, run the files in `supabase/migrations/` **in filename order**.
4. In the Clerk dashboard, turn on Email with code verification and make it required. Turn Phone off.
5. Run `npm run dev`, then open http://localhost:3000.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Build for production |
| `npm test` | Run the unit tests (draw, crypto, validators) |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Check types with TypeScript |

See `CLAUDE.md` for the architecture and the privacy rules every change must keep.
