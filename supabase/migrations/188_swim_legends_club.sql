-- Apply after 187. Existing private careers stay private until their owners opt in.
-- The club key is independent of the Simkoll profile and is replaced on game reset.
alter table public.swim_legends_players
  add column if not exists club_key uuid not null default gen_random_uuid(),
  add column if not exists club_group text references public.training_groups(id) on delete set null,
  add column if not exists club_stats jsonb;

create unique index if not exists swim_legends_club_key on public.swim_legends_players (club_key);
create index if not exists swim_legends_club_group on public.swim_legends_players (club_group) where club_group is not null;

-- One board per group and Stockholm week. The API updates a board with a
-- revision check, so a lineup change and a swimmer starting cannot cross.
-- Only club keys, team settings and game results belong here.
create table if not exists public.swim_legends_relays (
  group_id text not null references public.training_groups(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  revision integer not null default 1 check (revision > 0),
  published boolean not null default false,
  simulated boolean not null default false,
  event text not null check (event in ('freestyle','medley')),
  teams jsonb not null check (jsonb_typeof(teams) = 'array' and jsonb_array_length(teams) between 1 and 32),
  swims jsonb not null default '{}'::jsonb check (jsonb_typeof(swims) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (group_id, week_start)
);
alter table public.swim_legends_relays enable row level security;
revoke all on public.swim_legends_relays from public, anon, authenticated;
grant select,insert,update,delete on public.swim_legends_relays to service_role;
notify pgrst, 'reload schema';
