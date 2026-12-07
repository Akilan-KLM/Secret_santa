-- KLM Secret Santa — initial schema
-- Access model: the browser NEVER talks to Supabase directly. All reads/writes go
-- through Next.js route handlers that verify the Clerk session and use the
-- service-role key. RLS is enabled on every table with NO policies, and anon /
-- authenticated are revoked, so the Data API exposes nothing.

-- Supabase keeps pgcrypto in the "extensions" schema
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- game (single row)
create table public.game (
  id            smallint primary key default 1 check (id = 1),
  title         text not null default 'KLM Secret Santa',
  budget_min    integer check (budget_min is null or budget_min >= 0),
  budget_max    integer not null default 500 check (budget_max > 0),
  currency      text not null default 'INR',
  budget_note   text,
  exchange_date date,
  invite_token  text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  status        text not null default 'open' check (status in ('open', 'drawn')),
  draw_round    integer not null default 0,
  drawn_at      timestamptz,
  updated_at    timestamptz not null default now(),
  constraint budget_range check (budget_min is null or budget_min <= budget_max)
);
insert into public.game (id) values (1);

-- ---------------------------------------------------------------- participants
create table public.participants (
  id                       uuid primary key default gen_random_uuid(),
  display_name             text not null check (char_length(display_name) between 1 and 60),
  email                    text,
  phone                    text,
  clerk_user_id            text,
  claimed_at               timestamptz,
  -- personal keypair (created in the browser; private key wrapped by PIN / recovery code)
  personal_public_key      text,
  personal_key_pin_locked  text,
  personal_key_recovery_locked text,
  -- mailbox keypair (created by the server; private key server-locked only until the draw)
  mailbox_public_key       text not null,
  mailbox_private_key_server_locked text,
  mailbox_version          integer not null default 1,
  -- draw result sealed to this participant's personal public key
  sealed_result            text,
  created_at               timestamptz not null default now()
);
create unique index participants_name_uq  on public.participants (lower(display_name));
create unique index participants_email_uq on public.participants (lower(email)) where email is not null;
create unique index participants_phone_uq on public.participants (phone) where phone is not null;
create unique index participants_clerk_uq on public.participants (clerk_user_id) where clerk_user_id is not null;

-- ---------------------------------------------------------------- wishlist items
create table public.wishlist_items (
  id               uuid primary key default gen_random_uuid(),
  participant_id   uuid not null references public.participants (id) on delete cascade,
  ciphertext       text not null,   -- AES-GCM {title, note, link, price, priority}
  iv               text not null,
  key_for_owner    text not null,   -- item key sealed to owner personal public key
  key_for_mailbox  text not null,   -- item key sealed to owner mailbox public key
  mailbox_version  integer not null,
  image_path       text,            -- encrypted blob in storage bucket wishlist-blobs
  image_iv         text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index wishlist_items_participant_idx on public.wishlist_items (participant_id);

-- ---------------------------------------------------------------- profile (surprise-me + preferences)
create table public.profiles (
  participant_id   uuid primary key references public.participants (id) on delete cascade,
  ciphertext       text not null,
  iv               text not null,
  key_for_owner    text not null,
  key_for_mailbox  text not null,
  mailbox_version  integer not null,
  has_content      boolean not null default false,
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------- PIN attempt limiter
create table public.pin_attempts (
  clerk_user_id  text primary key,
  failed_count   integer not null default 0,
  locked_until   timestamptz
);

-- ---------------------------------------------------------------- lock everything down
alter table public.game           enable row level security;
alter table public.participants   enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.profiles       enable row level security;
alter table public.pin_attempts   enable row level security;

revoke all on public.game, public.participants, public.wishlist_items,
              public.profiles, public.pin_attempts from anon, authenticated;

-- The app's server uses the service role. Grant explicitly in case the project
-- does not auto-expose new tables to the Data API.
grant usage on schema public to service_role;
grant all on public.game, public.participants, public.wishlist_items,
             public.profiles, public.pin_attempts to service_role;

-- ---------------------------------------------------------------- atomic draw
-- Called by the server with the already-sealed results. Runs in one transaction:
-- refuses unless status = 'open', writes every sealed result, wipes every
-- server-locked mailbox key, flips status. Pairs never reach the database.
create or replace function public.commit_draw(results jsonb, expected_round integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r jsonb;
  updated integer;
begin
  update public.game
     set status = 'drawn', drawn_at = now(), updated_at = now(),
         draw_round = draw_round + 1
   where id = 1 and status = 'open' and draw_round = expected_round;
  get diagnostics updated = row_count;
  if updated = 0 then
    raise exception 'draw_already_done' using errcode = 'P0001';
  end if;

  for r in select * from jsonb_array_elements(results) loop
    update public.participants
       set sealed_result = r->>'sealed'
     where id = (r->>'id')::uuid;
  end loop;

  -- explicit WHERE keeps pg-safeupdate happy
  update public.participants
     set mailbox_private_key_server_locked = null
   where mailbox_private_key_server_locked is not null;
end;
$$;
revoke all on function public.commit_draw(jsonb, integer) from public, anon, authenticated;
grant execute on function public.commit_draw(jsonb, integer) to service_role;

-- refresh the Data API schema cache so the new tables are visible immediately
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------- storage (private)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishlist-blobs', 'wishlist-blobs', false, 2097152, array['application/octet-stream'])
on conflict (id) do nothing;
