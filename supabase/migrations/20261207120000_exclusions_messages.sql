-- KLM Secret Santa — exclusions, "draw only ready people", anonymous Santa ↔ giftee messages
-- Run AFTER 20261207000000_init.sql. Same access model: server-only, RLS on, no policies.

-- ---------------------------------------------------------------- exclusions
-- "These two must not draw each other" (both directions). Stored as an ordered pair a < b.
create table if not exists public.exclusions (
  a          uuid not null references public.participants (id) on delete cascade,
  b          uuid not null references public.participants (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  constraint exclusions_ordered check (a < b)
);

-- ---------------------------------------------------------------- anonymous messages
-- One thread per GIFTEE (receiver_id). The Santa is never recorded: Santa requests are
-- authorised by a random santa token (only its hash is stored, on the receiver's row),
-- and the browser sends them without cookies, so the server can't tell who the Santa is.
alter table public.participants add column if not exists santa_token_hash text;

create table if not exists public.messages (
  id               uuid primary key default gen_random_uuid(),
  receiver_id      uuid not null references public.participants (id) on delete cascade,
  from_role        text not null check (from_role in ('santa', 'giftee')),
  ciphertext       text not null,
  iv               text not null,
  key_for_giftee   text not null,   -- msg key sealed to the giftee's personal public key
  key_for_mailbox  text not null,   -- msg key sealed to the giftee's mailbox public key (Santa holds it)
  created_at       timestamptz not null default now()
);
create index if not exists messages_receiver_idx on public.messages (receiver_id, created_at);

alter table public.exclusions enable row level security;
alter table public.messages   enable row level security;
revoke all on public.exclusions, public.messages from anon, authenticated;
grant all on public.exclusions, public.messages to service_role;

-- ---------------------------------------------------------------- draw commit (v2)
-- results:      [{ id: giver, sealed }]            — sealed to each giver's personal key
-- token_hashes: [{ id: receiver, hash }]           — keyed by RECEIVER only, never by giver
-- Only people in `results` were in the draw; everyone else stays without a result.
drop function if exists public.commit_draw(jsonb, integer);
create or replace function public.commit_draw(results jsonb, token_hashes jsonb, expected_round integer)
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

  delete from public.messages where true;

  for r in select * from jsonb_array_elements(results) loop
    update public.participants set sealed_result = r->>'sealed' where id = (r->>'id')::uuid;
  end loop;

  for r in select * from jsonb_array_elements(token_hashes) loop
    update public.participants set santa_token_hash = r->>'hash' where id = (r->>'id')::uuid;
  end loop;

  update public.participants
     set mailbox_private_key_server_locked = null
   where mailbox_private_key_server_locked is not null;
end;
$$;
revoke all on function public.commit_draw(jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function public.commit_draw(jsonb, jsonb, integer) to service_role;

notify pgrst, 'reload schema';
