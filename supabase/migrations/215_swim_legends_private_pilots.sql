-- After 214. All pilot features default to off. Existing players keep
-- group-only visibility, including those already sharing times in their group.
begin;
alter table public.swim_legends_players
  add column if not exists club_friends boolean not null default false,
  add column if not exists club_friend_duels boolean not null default false;
alter table public.swim_legends_relays add column if not exists club_wide boolean not null default false;
alter table public.swim_legends_relay_seasons add column if not exists club_wide boolean not null default false;

-- A club-wide weekly race has one host board. Serialise competing lineup
-- changes on the player rows (in key order), including local publications.
create or replace function public.legends_weekly_lineup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  swimmers uuid[];
begin
  if not new.published then return new; end if;
  select array_agg(k::uuid order by k) into swimmers
    from jsonb_array_elements(new.teams) t cross join lateral jsonb_array_elements_text(t->'ids') k
    where k is not null;
  perform club_key from public.swim_legends_players where club_key=any(swimmers) order by club_key for update;
  if exists (
    select 1 from public.swim_legends_relays r
    cross join lateral jsonb_array_elements(r.teams) t
    where r.week_start=new.week_start and r.group_id<>new.group_id and r.published
      and (t->'ids') ?| swimmers::text[]
  ) then
    raise exception 'legends_week_taken' using errcode='23505';
  end if;
  return new;
end $$;
revoke all on function public.legends_weekly_lineup() from public,anon,authenticated;
drop trigger if exists legends_weekly_lineup on public.swim_legends_relays;
create trigger legends_weekly_lineup before insert or update of teams,published,club_wide
  on public.swim_legends_relays for each row execute function public.legends_weekly_lineup();

create table if not exists public.swim_legends_pilots (
  setting_key text primary key check (setting_key in ('swim_legends_chat_pilot','swim_legends_hangout','swim_legends_room_ai')),
  setting_value jsonb not null check (jsonb_typeof(setting_value)='object'
    and setting_value ? 'revision' and jsonb_typeof(setting_value->'enabled')='boolean'
    and octet_length(setting_value::text)<=case when setting_key='swim_legends_room_ai' then 65536 else 8192 end),
  updated_at timestamptz not null default now()
);
alter table public.swim_legends_pilots enable row level security;
revoke all on public.swim_legends_pilots from public, anon, authenticated, service_role;
grant select,insert,update on public.swim_legends_pilots to service_role;

-- A new club membership requires new consent. Cancel a pairing if someone
-- leaves or revokes club-wide visibility. Invalidate pending API writes too.
create or replace function public.legends_clear_social() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' then
    if new.club_group is distinct from old.club_group or new.club_group is null then
      new.club_friends=false;
    end if;
    if not new.club_friends then new.club_friend_duels=false; end if;
    if old.club_group is not distinct from new.club_group and
      not (old.club_friends and not new.club_friends) then return new; end if;
  end if;
  update public.swim_legends_pilots
    set setting_value=jsonb_build_object('enabled',false,'config',gen_random_uuid(),'revision',gen_random_uuid()),updated_at=now()
    where setting_key='swim_legends_hangout' and setting_value->'pair' ? old.club_key::text
      and (tg_op='DELETE' or new.club_group is distinct from old.club_group
        or setting_value->'groups'->>0 is distinct from setting_value->'groups'->>1);
  -- Stop matching immediately. Keep billing counters through the day even
  -- when a participant leaves. Old reservation callbacks cannot reopen a room.
  update public.swim_legends_pilots
    set setting_value=setting_value || jsonb_build_object('revision',gen_random_uuid(),'config',gen_random_uuid(),
      'enabled',setting_value->'enabled'='true'::jsonb and jsonb_array_length(setting_value->'allowed')>2,
      'present','{}'::jsonb,'allowed',(setting_value->'allowed')-old.club_key::text,
      'events',coalesce((select jsonb_agg(case when e->'pair' ? old.club_key::text then e-'lines'-'skills'-'topic'-'starts' else e end)
        from jsonb_array_elements(setting_value->'events') e),'[]'::jsonb)),updated_at=now()
    where setting_key='swim_legends_room_ai' and setting_value->'allowed' ? old.club_key::text;
  if tg_op='DELETE' then
    update public.swim_legends_pilots
      set setting_value=(setting_value-'memory')||jsonb_build_object('revision',gen_random_uuid()),updated_at=now()
      where setting_key='swim_legends_chat_pilot' and setting_value->>'profileId'=old.profile_id::text;
    return old;
  end if;
  return new;
end $$;
revoke all on function public.legends_clear_social() from public,anon,authenticated;
drop trigger if exists legends_clear_social on public.swim_legends_players;
create trigger legends_clear_social before delete or update of club_group,club_friends,club_friend_duels
  on public.swim_legends_players for each row execute function public.legends_clear_social();

create or replace function public.legends_unlink_pilot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' and new.linked_profile_id is not distinct from old.linked_profile_id
    and new.role='superadmin' and new.status='active' then return new; end if;
  update public.swim_legends_pilots
    set setting_value=(setting_value-'memory')||jsonb_build_object('enabled',false,'revision',gen_random_uuid()),updated_at=now()
    where setting_key='swim_legends_chat_pilot' and setting_value->>'owner'=old.id::text;
  return null;
end $$;
revoke all on function public.legends_unlink_pilot() from public,anon,authenticated;
drop trigger if exists legends_unlink_pilot on public.coach_accounts;
create trigger legends_unlink_pilot after delete or update of linked_profile_id,status,role
  on public.coach_accounts for each row execute function public.legends_unlink_pilot();

-- A capability marker only, never store membership, responses or memory in
-- app_settings. Older deployments continue to use their group-only queries.
insert into public.app_settings (setting_key,setting_value)
values ('swim_legends_social','{"version":215}'::jsonb) on conflict (setting_key) do nothing;
notify pgrst,'reload schema';
commit;
