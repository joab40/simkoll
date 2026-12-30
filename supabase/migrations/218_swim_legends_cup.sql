-- Norrlandscupen. Only game identities and bounded game replays.
begin;
create table if not exists public.swim_legends_cup_teams (
  id uuid primary key default gen_random_uuid(),
  revision integer not null default 1 check (revision>0),
  name text not null check (char_length(btrim(name)) between 1 and 22),
  color integer not null check (color between 0 and 5),
  crest integer not null check (crest between 0 and 5),
  category text not null check (category in ('Dam','Herr','Mixed')),
  -- First member is captain. A departure may leave a short-handed team.
  members uuid[] not null check (cardinality(members) between 1 and 8),
  stats jsonb not null default '{}' check (jsonb_typeof(stats)='object'),
  results jsonb not null default '[]' check (jsonb_array_length(results)<=16)
);
create index if not exists swim_legends_cup_members on public.swim_legends_cup_teams using gin (members);
create table if not exists public.swim_legends_cup_slots (
  player uuid not null,
  mixed boolean not null,
  team uuid not null references public.swim_legends_cup_teams(id) on delete cascade,
  primary key (player,mixed)
);
create index if not exists swim_legends_cup_slots_team on public.swim_legends_cup_slots(team);
alter table public.swim_legends_cup_teams enable row level security;
alter table public.swim_legends_cup_slots enable row level security;
revoke all on public.swim_legends_cup_teams, public.swim_legends_cup_slots from public, anon, authenticated;
grant select,insert,update,delete on public.swim_legends_cup_teams to service_role;
grant select on public.swim_legends_cup_slots to service_role;

-- The unique index arbitrates competing captains, including reserves, even
-- if one of the simultaneous requests is for a different single-sex class.
create or replace function public.swim_legends_sync_cup_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A bulk reset can already have removed the other swimmers in this
  -- statement. Their own AFTER triggers release the remaining slots.
  if tg_op='UPDATE' and new.category=old.category and new.members <@ old.members
     and cardinality(new.members)<cardinality(old.members) then
    delete from public.swim_legends_cup_slots where team=new.id and not(player=any(new.members));
    return new;
  end if;
  perform club_key from public.swim_legends_players where club_key=any(new.members)
    and club_group is not null order by club_key for share;
  if (select count(*) from public.swim_legends_players where club_key=any(new.members)
      and club_group is not null)<>cardinality(new.members) then
    raise exception 'inactive or duplicate swimmer' using errcode='23514';
  end if;
  delete from public.swim_legends_cup_slots where team=new.id;
  insert into public.swim_legends_cup_slots(player,mixed,team)
    select member,new.category='Mixed',new.id from unnest(new.members) member order by member;
  return new;
end $$;
revoke all on function public.swim_legends_sync_cup_slots() from public,anon,authenticated;
drop trigger if exists sync_cup_slots on public.swim_legends_cup_teams;
create trigger sync_cup_slots after insert or update of category,members on public.swim_legends_cup_teams
for each row execute function public.swim_legends_sync_cup_slots();

create or replace function public.swim_legends_leave_cup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' and new.club_key=old.club_key and new.club_group is not distinct from old.club_group then return new; end if;
  delete from public.swim_legends_cup_teams where members=array[old.club_key];
  update public.swim_legends_cup_teams set members=array_remove(members,old.club_key), revision=revision+1,
    results=coalesce((select jsonb_agg(r order by n) from jsonb_array_elements(results) with ordinality as x(r,n)
      where not ((r->'ids') ? old.club_key::text)),'[]')
    where members @> array[old.club_key];
  return null;
end $$;
revoke all on function public.swim_legends_leave_cup() from public,anon,authenticated;
drop trigger if exists leave_cup on public.swim_legends_players;
create trigger leave_cup after delete or update of club_key,club_group on public.swim_legends_players
for each row execute function public.swim_legends_leave_cup();
commit;
