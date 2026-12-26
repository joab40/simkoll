-- After 205. Presence is a short lease for the map only. No coordinates,
-- activity log or connection to the coach's club_live setting.
begin;
alter table public.swim_legends_players add column if not exists map_until timestamptz;

create table if not exists public.swim_legends_waves (
  sender uuid primary key references public.swim_legends_players(club_key) on delete cascade,
  recipient uuid not null references public.swim_legends_players(club_key) on delete cascade,
  club_group text not null,
  id uuid not null default gen_random_uuid(),
  expires_at timestamptz not null default now()+interval '30 seconds',
  check (sender<>recipient)
);
alter table public.swim_legends_waves enable row level security;
revoke all on public.swim_legends_waves from public, anon, authenticated;
grant select,insert,delete on public.swim_legends_waves to service_role;

-- One active wave per sender, even if several tabs send at the same time.
create or replace function public.legends_wave_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  perform club_key from public.swim_legends_players where club_key in (new.sender,new.recipient)
    and club_group=new.club_group order by club_key for update;
  if (select count(*) from public.swim_legends_players where club_key in (new.sender,new.recipient)
      and club_group=new.club_group)<>2 then
    raise sqlstate 'PT409' using message='unavailable';
  end if;
  delete from public.swim_legends_waves where expires_at<=now();
  if exists (select 1 from public.swim_legends_waves where sender=new.sender) then
    raise sqlstate 'PT429' using message='cooldown';
  end if;
  return new;
end $$;
drop trigger if exists legends_wave_guard on public.swim_legends_waves;
create trigger legends_wave_guard before insert on public.swim_legends_waves
  for each row execute function public.legends_wave_guard();

create or replace function public.legends_leave_map() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  new.map_until=null;
  delete from public.swim_legends_waves where sender=old.club_key or recipient=old.club_key;
  return new;
end $$;
drop trigger if exists legends_leave_map on public.swim_legends_players;
create trigger legends_leave_map before update of club_group on public.swim_legends_players
  for each row when (old.club_group is distinct from new.club_group)
  execute function public.legends_leave_map();
commit;
