-- Kvalkollen is opt-in. Assigning a class alone never publishes anything.
begin;
create table if not exists public.qualification_meets (
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(title) between 1 and 120),
  season int not null check(season between 2000 and 2100),
  starts date not null, ends date not null check(ends >= starts),
  standards jsonb not null check(jsonb_typeof(standards)='array' and jsonb_array_length(standards) between 1 and 1200)
);
create unique index if not exists qualification_season_title on public.qualification_meets(season,lower(trim(title)));
create table if not exists public.qualification_classes (
  meet_id uuid not null references public.qualification_meets on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check(length(category) between 1 and 60),
  visible boolean not null default false,
  primary key (meet_id, profile_id)
);
create index if not exists qualification_swimmer on public.qualification_classes(profile_id,visible);
alter table public.qualification_meets enable row level security;
alter table public.qualification_classes enable row level security;
revoke all on public.qualification_meets,public.qualification_classes from public,anon,authenticated;
grant select,insert,update,delete on public.qualification_meets,public.qualification_classes to service_role;
commit;
