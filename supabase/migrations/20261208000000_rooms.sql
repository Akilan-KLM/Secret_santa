-- KLM Secret Santa — ROOMS. Replaces the single-game schema.
-- ⚠️ Drops the old single-game tables and their (test) data.
-- Access model unchanged: server-only (service role), RLS on, no policies.

drop function if exists public.commit_draw(jsonb, jsonb, integer);
drop function if exists public.commit_draw(jsonb, integer);
drop table if exists public.messages cascade;
drop table if exists public.exclusions cascade;
drop table if exists public.wishlist_items cascade;
drop table if exists public.profiles cascade;
drop table if exists public.participants cascade;
drop table if exists public.pin_attempts cascade;
drop table if exists public.game cascade;

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- per-user keys (one PIN for all rooms)
create table public.user_keys (
  clerk_user_id   text primary key,
  public_key      text not null,
  pin_locked      text not null,
  recovery_locked text not null,
  updated_at      timestamptz not null default now()
);

create table public.pin_attempts (
  clerk_user_id  text primary key,
  failed_count   integer not null default 0,
  locked_until   timestamptz
);

-- ---------------------------------------------------------------- rooms
create table public.rooms (
  id             uuid primary key default gen_random_uuid(),
  title          text not null check (char_length(title) between 1 and 80),
  owner_clerk_id text not null,
  budget_min     integer check (budget_min is null or budget_min >= 0),
  budget_max     integer not null check (budget_max > 0),
  currency       text not null default 'INR',
  budget_note    text,
  reveal_date    date not null,
  invite_token   text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  status         text not null default 'open' check (status in ('open', 'drawn')),
  draw_round     integer not null default 0,
  drawn_at       timestamptz,
  created_at     timestamptz not null default now(),
  constraint budget_range check (budget_min is null or budget_min <= budget_max)
);
create index rooms_owner_idx on public.rooms (owner_clerk_id);

-- ---------------------------------------------------------------- participants (a name in a room)
create table public.participants (
  id                                uuid primary key default gen_random_uuid(),
  room_id                           uuid not null references public.rooms (id) on delete cascade,
  display_name                      text not null check (char_length(display_name) between 1 and 60),
  email                             text,
  clerk_user_id                     text,
  claimed_at                        timestamptz,
  mailbox_public_key                text not null,
  mailbox_private_key_server_locked text,
  mailbox_version                   integer not null default 1,
  sealed_result                     text,
  santa_token_hash                  text,
  created_at                        timestamptz not null default now()
);
create unique index participants_room_name_uq  on public.participants (room_id, lower(display_name));
create unique index participants_room_email_uq on public.participants (room_id, lower(email)) where email is not null;
create unique index participants_room_clerk_uq on public.participants (room_id, clerk_user_id) where clerk_user_id is not null;
create index participants_clerk_idx on public.participants (clerk_user_id);

-- ---------------------------------------------------------------- wishlist + profile (per room)
create table public.wishlist_items (
  id               uuid primary key default gen_random_uuid(),
  participant_id   uuid not null references public.participants (id) on delete cascade,
  ciphertext       text not null,
  iv               text not null,
  key_for_owner    text not null,
  key_for_mailbox  text not null,
  mailbox_version  integer not null,
  image_path       text,
  image_iv         text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index wishlist_items_participant_idx on public.wishlist_items (participant_id);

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

-- ---------------------------------------------------------------- exclusions + messages
create table public.exclusions (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  a          uuid not null references public.participants (id) on delete cascade,
  b          uuid not null references public.participants (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  constraint exclusions_ordered check (a < b)
);
create index exclusions_room_idx on public.exclusions (room_id);

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  receiver_id      uuid not null references public.participants (id) on delete cascade,
  from_role        text not null check (from_role in ('santa', 'giftee')),
  ciphertext       text not null,
  iv               text not null,
  key_for_giftee   text not null,
  key_for_mailbox  text not null,
  created_at       timestamptz not null default now()
);
create index messages_receiver_idx on public.messages (receiver_id, created_at);

-- ---------------------------------------------------------------- lock down
do $$
declare t text;
begin
  foreach t in array array['user_keys','pin_attempts','rooms','participants','wishlist_items','profiles','exclusions','messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- atomic draw for one room
create or replace function public.commit_room_draw(p_room uuid, results jsonb, token_hashes jsonb, expected_round integer)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r jsonb;
  updated integer;
begin
  update public.rooms
     set status = 'drawn', drawn_at = now(), draw_round = draw_round + 1
   where id = p_room and status = 'open' and draw_round = expected_round;
  get diagnostics updated = row_count;
  if updated = 0 then
    raise exception 'draw_already_done' using errcode = 'P0001';
  end if;

  delete from public.messages m using public.participants p
   where m.receiver_id = p.id and p.room_id = p_room;

  for r in select * from jsonb_array_elements(results) loop
    update public.participants set sealed_result = r->>'sealed'
     where id = (r->>'id')::uuid and room_id = p_room;
  end loop;
  for r in select * from jsonb_array_elements(token_hashes) loop
    update public.participants set santa_token_hash = r->>'hash'
     where id = (r->>'id')::uuid and room_id = p_room;
  end loop;

  update public.participants
     set mailbox_private_key_server_locked = null
   where room_id = p_room and mailbox_private_key_server_locked is not null;
end;
$$;
revoke all on function public.commit_room_draw(uuid, jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function public.commit_room_draw(uuid, jsonb, jsonb, integer) to service_role;

-- photos bucket (kept from before; created here too for fresh projects)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishlist-blobs', 'wishlist-blobs', false, 2097152, array['application/octet-stream'])
on conflict (id) do nothing;

notify pgrst, 'reload schema';
