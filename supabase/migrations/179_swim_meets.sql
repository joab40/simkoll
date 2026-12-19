-- Apply after 174. Only the authenticated Simkoll server may access these records.
begin;
create table if not exists public.swim_meets (
  id uuid primary key default gen_random_uuid(),
  title text not null, city text not null, course text not null,
  start_date date not null, end_date date not null check (end_date >= start_date),
  source text not null check (source in ('lef','pdf','manual')),
  events jsonb not null check (jsonb_typeof(events) = 'array'),
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);
create unique index if not exists swim_meet_identity on public.swim_meets(lower(trim(title)),start_date);

create table if not exists public.swim_meet_starts (
  meet_id uuid not null references public.swim_meets on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  event_no integer not null check(event_no>0),
  team text not null default '', leg integer not null default 0,
  seed text not null default '', pool text not null default '', changed_at timestamptz,
  primary key (meet_id,profile_id,event_no),
  check ((team='' and leg=0) or (team<>'' and leg between 1 and 20))
);
create unique index if not exists swim_one_leg on public.swim_meet_starts(meet_id,event_no,team,leg) where leg>0;
create index if not exists swim_starts_profile on public.swim_meet_starts(profile_id,meet_id);

-- A proposal cannot claim a licence or link any starts.
create table if not exists public.swimmer_license_proposals (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  license_code text not null check(license_code ~ '^[A-Z0-9]{3,16}$' and license_code ~ '[0-9]'
    and length(regexp_replace(license_code,'[^0-9]','','g')) < 10),
  updated_at timestamptz not null default now()
);
alter table public.swim_meets enable row level security;
alter table public.swim_meet_starts enable row level security;
alter table public.swimmer_license_proposals enable row level security;
revoke all on public.swim_meets,public.swim_meet_starts,public.swimmer_license_proposals from public,anon,authenticated;
grant select,insert,update,delete on public.swim_meets,public.swim_meet_starts,public.swimmer_license_proposals to service_role;

drop trigger if exists check_proposal on public.swimmer_license_proposals;
create trigger check_proposal before insert or update on public.swimmer_license_proposals
  for each row execute function public.check_competition_license_profile();

create or replace function public.clear_meet_data()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'profiles' then
    delete from public.swim_meet_starts where profile_id = new.id;
    delete from public.swimmer_license_proposals where profile_id = new.id;
  else
    delete from public.swimmer_license_proposals where profile_id = new.profile_id;
  end if;
  return new;
end;
$$;
revoke all on function public.clear_meet_data() from public,anon,authenticated;
drop trigger if exists clear_archived_meets on public.profiles;
create trigger clear_archived_meets after update of active,approval_status on public.profiles
  for each row when (not new.active or new.approval_status='rejected') execute function public.clear_meet_data();
drop trigger if exists clear_license_proposal on public.swimmer_competition_licenses;
create trigger clear_license_proposal after insert or update on public.swimmer_competition_licenses
  for each row execute function public.clear_meet_data();

-- All changes for one race (including swaps between two teams) commit together.
create or replace function public.save_swim_meet(p_meta jsonb,p_starts jsonb,p_allowed uuid[])
returns uuid language plpgsql set search_path = '' as $$
declare
  target uuid := (p_meta->>'id')::uuid;
  editing boolean := target is not null;
begin
  if jsonb_array_length(p_starts) < 1 then raise exception 'Missing starts'; end if;
  if editing then
    update public.swim_meets set revision=revision+1,updated_at=now(),
      events=events || coalesce(p_meta->'add_events','[]'::jsonb)
      where id=target and revision=(p_meta->>'revision')::int;
    if not found then raise exception 'Changed meet' using errcode='PT409'; end if;
    if exists (select from jsonb_to_recordset(p_starts) as x(leg int) where coalesce(x.leg,0)<1)
      then raise exception 'Relay legs only'; end if;
    if exists (select from public.swim_meet_starts s
      join jsonb_to_recordset(p_starts) as x(event_no int,team text) using(event_no,team)
      where s.meet_id=target and not (s.profile_id=any(p_allowed)))
      then raise exception 'Restricted team' using errcode='PT403'; end if;
    delete from public.swim_meet_starts s using jsonb_to_recordset(p_starts) as x(event_no int,team text)
      where s.meet_id=target and s.leg>0 and s.event_no=x.event_no and s.team=x.team;
  else
    insert into public.swim_meets(title,city,course,start_date,end_date,source,events)
      values(p_meta->>'title',p_meta->>'city',p_meta->>'course',(p_meta->>'start')::date,
        (p_meta->>'end')::date,p_meta->>'source',p_meta->'events') returning id into target;
  end if;
  perform 1 from public.profiles where id=any(p_allowed) and active and approval_status='approved'
    order by id for share;
  if exists (select from jsonb_to_recordset(p_starts) as x(profile_id uuid)
    where not exists (select from public.profiles where id=x.profile_id and id=any(p_allowed)
      and active and approval_status='approved'))
    then raise exception 'Invalid profile' using errcode='23503'; end if;
  insert into public.swim_meet_starts(meet_id,profile_id,event_no,team,leg,seed,pool,changed_at)
    select target,x.profile_id,x.event_no,x.team,x.leg,x.seed,x.pool,case when editing then now() end
    from jsonb_to_recordset(p_starts) as x(profile_id uuid,event_no int,team text,leg int,seed text,pool text);
  return target;
end;
$$;
revoke all on function public.save_swim_meet(jsonb,jsonb,uuid[]) from public,anon,authenticated;
grant execute on function public.save_swim_meet(jsonb,jsonb,uuid[]) to service_role;
commit;
