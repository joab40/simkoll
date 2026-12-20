-- One private counter per player and game. No replay or session history.
create table if not exists public.arcade_plays (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  game_key text not null,
  rounds bigint not null default 0 check (rounds >= 0),
  primary key (profile_id, game_key)
);
alter table public.arcade_plays enable row level security;
revoke all on public.arcade_plays from public, anon, authenticated;
grant select, insert, update, delete on public.arcade_plays to service_role;

-- Historical scores only record a weekly best. Credit each known week
-- once. Rally's time board can also contain players without a weekly score.
insert into public.arcade_plays (profile_id, game_key, rounds)
select profile_id, case when game_key like 'downhill-%' then 'downhill' else game_key end, count(*)
from public.game_scores group by 1, 2
on conflict do nothing;
insert into public.arcade_plays (profile_id, game_key, rounds)
select distinct profile_id, 'rally', 1 from public.rally_times
on conflict do nothing;

create or replace function public.record_arcade_round(p_profile_id uuid, p_game_key text)
returns void language sql security invoker set search_path = '' as $$
  insert into public.arcade_plays (profile_id, game_key, rounds)
  values (p_profile_id, p_game_key, 1)
  on conflict (profile_id, game_key) do update
    set rounds = public.arcade_plays.rounds + 1;
$$;
revoke all on function public.record_arcade_round(uuid, text) from public, anon, authenticated;
grant execute on function public.record_arcade_round(uuid, text) to service_role;

-- Read just one best result per game and player, irrespective of how
-- many seasons the player has been active.
create or replace view public.arcade_records with (security_invoker = true) as
select b.profile_id, b.game_key, b.score, b.created_at,
       json_build_object('display_name', p.display_name) as profiles
from (
  select distinct on (game_key, profile_id) profile_id, game_key, score, created_at
  from public.game_scores
  order by game_key, profile_id, score desc, created_at asc
) as b join public.profiles p on p.id = b.profile_id;
revoke all on public.arcade_records from public, anon, authenticated;
grant select on public.arcade_records to service_role;
