-- One private, account-bound swimmer. This is independent of the poll and Simkoll points.
create table if not exists public.swim_legends_players (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 16),
  model jsonb not null check (jsonb_typeof(model) = 'object' and octet_length(model::text) < 2048),
  revision integer not null default 1 check (revision > 0),
  first_start boolean not null default false,
  first_relay boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.swim_legends_players enable row level security;
revoke all on public.swim_legends_players from public, anon, authenticated;
grant select, insert, update, delete on public.swim_legends_players to service_role;
