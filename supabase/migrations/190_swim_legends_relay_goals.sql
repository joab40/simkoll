-- Apply after 189. Ordered club keys identify a lineup independently of
-- team names and lanes. No profiles, real training data or race snapshots.
create table if not exists public.swim_legends_relay_goals (
  group_ids text[] not null check (cardinality(group_ids) between 1 and 4),
  members uuid[] not null check (cardinality(members) = 4),
  discipline text not null check (discipline ~ '^(km-(25-(25|50|100)|50-(50|100))|(week|sim)-25-25)-(medley|freestyle)$'),
  targets jsonb not null default '{}'::jsonb check (jsonb_typeof(targets) = 'object'
    and targets - array['exchange','spread','total']::text[] = '{}'::jsonb),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (group_ids, members, discipline)
);
alter table public.swim_legends_relay_goals enable row level security;
revoke all on public.swim_legends_relay_goals from public, anon, authenticated;
grant select,insert,update on public.swim_legends_relay_goals to service_role;
notify pgrst, 'reload schema';
