-- After 188. Pseudonymous club keys only. No relation to real competition results.
create table if not exists public.swim_legends_championships (
  id uuid primary key default gen_random_uuid(),
  group_ids text[] not null check (cardinality(group_ids) between 1 and 32),
  title text not null check (char_length(title) between 1 and 64),
  venue text not null check (char_length(venue) between 1 and 60),
  meet_date date not null,
  pool integer not null check (pool in (25,50)),
  lanes integer not null check (lanes in (4,6,8)),
  format text not null check (format in ('direct','qualify')),
  entry_mode text not null check (entry_mode in ('coach','self')),
  status text not null check (status in ('draft','open','seeded','racing','finished')),
  events jsonb not null check (jsonb_typeof(events)='array' and jsonb_array_length(events)<=32),
  heats jsonb not null default '[]'::jsonb check (jsonb_typeof(heats)='array'),
  lineup jsonb not null default '{}'::jsonb check (jsonb_typeof(lineup)='object'),
  records jsonb not null default '{}'::jsonb check (jsonb_typeof(records)='object'),
  revision integer not null default 1 check (revision>0),
  published_revision integer not null default 0 check (published_revision between 0 and revision),
  updated_at timestamptz not null default now()
);
create index if not exists swim_legends_championships_by_date on public.swim_legends_championships(meet_date desc,id);
create index if not exists swim_legends_championships_by_group on public.swim_legends_championships using gin(group_ids);
alter table public.swim_legends_championships enable row level security;
revoke all on public.swim_legends_championships from public, anon, authenticated;
grant select,insert,update,delete on public.swim_legends_championships to service_role;
notify pgrst, 'reload schema';
