-- Apply after 190. One revision covers the fixture, its challenges, the
-- locked simulation and its publication. No credentials or real swim times.
create table if not exists public.swim_legends_relay_seasons (
  id uuid primary key default gen_random_uuid(),
  group_id text not null references public.training_groups(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 60),
  first_date date not null,
  interval_weeks integer not null check (interval_weeks between 1 and 4),
  status text not null check (status in ('draft','active','finished')),
  teams jsonb not null check (jsonb_typeof(teams)='array' and jsonb_array_length(teams) between 2 and 8),
  rounds jsonb not null check (jsonb_typeof(rounds)='array' and
    jsonb_array_length(rounds)=2*(jsonb_array_length(teams)-1+jsonb_array_length(teams)%2)),
  looks jsonb not null default '{}'::jsonb check (jsonb_typeof(looks)='object'),
  revision integer not null default 1 check (revision>0),
  updated_at timestamptz not null default now()
);
create index if not exists swim_legends_season_group on public.swim_legends_relay_seasons(group_id,first_date desc);
alter table public.swim_legends_relay_seasons enable row level security;
revoke all on public.swim_legends_relay_seasons from public, anon, authenticated;
grant select,insert,update,delete on public.swim_legends_relay_seasons to service_role;
notify pgrst, 'reload schema';
