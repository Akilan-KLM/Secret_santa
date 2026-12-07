# Secret_santa

KLM's office Secret Santa web app, with a red-and-white Christmas theme. The admin adds names and shares one invite link on WhatsApp. Each person picks their name, verifies their email, sets a Secret PIN and builds a wishlist with photos, Amazon/Flipkart links and prices. After the draw, everyone sees only their own giftee.

**Nobody can see who anyone's Santa is, including the admin and anyone with database access.** Wishlists, photos and draw results are encrypted in the browser, and each person unlocks their own with their PIN.

## Features
- Invite link with WhatsApp sharing, a name picker and an email code
- Secret PIN, with a one-time recovery code and an optional "remember on this device"
- Wishlist items with priority stars, store badges, prices and an over-budget warning, plus "Surprise me" interests and a sizes/preferences card
- Draw that includes only people who are ready, with "don't pair these" exclusion rules and no self or 2-person swaps
- Giftee reveal with a gift-box animation and a Hide button that only the PIN can undo; the wishlist refreshes automatically, and gift ideas match the budget
- Anonymous Santa ↔ giftee questions
- Admin tools: budget, exchange date, names, unclaim/remove, reset draw, delete all

## Stack
Next.js 16 (App Router) · Clerk (email-code sign-in) · Supabase (Postgres + private Storage) · Tailwind CSS v4 · Motion · Vercel

## Setup
1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill in:
   - the Clerk keys
   - the Supabase URL and service-role key
   - `MAILBOX_SERVER_KEY` (the command to generate it is in the file)
   - `ADMIN_EMAILS`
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
