begin;

create table if not exists public.club_quiz_lobby_presence (
  quiz_id uuid not null references public.club_quizzes(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null,
  primary key (quiz_id, profile_id)
);

alter table public.club_quiz_lobby_presence enable row level security;
revoke all on public.club_quiz_lobby_presence from public, anon, authenticated;
grant select, insert, update on public.club_quiz_lobby_presence to service_role;

create or replace function public.club_quiz_live_lobby_state(p_quiz uuid, p_profile uuid, p_groups text[], p_loaded_round integer)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  state jsonb;
  in_lobby boolean := false;
  seen_at timestamptz;
  participants jsonb;
begin
  if p_profile is not null then
    -- Keep the lobby open through registration if the trainer starts at the same time.
    perform 1 from public.club_quizzes
    where id = p_quiz and live_mode and published_at is not null and closed_at is null and live_round = -1
    for share;
    in_lobby := found;
  end if;

  state := public.club_quiz_live_state(p_quiz, p_profile, p_groups, p_loaded_round);
  if state->>'phase' <> 'lobby' then return state; end if;
  seen_at := clock_timestamp();

  if p_profile is not null then
    if in_lobby then
      insert into public.club_quiz_lobby_presence as presence (quiz_id, profile_id, last_seen_at)
      values (p_quiz, p_profile, seen_at)
      on conflict (quiz_id, profile_id) do update set last_seen_at = excluded.last_seen_at
      where presence.last_seen_at <= excluded.last_seen_at - interval '5 seconds';
    end if;
    return state;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'emoji', p.emoji)
    order by p.display_name, p.id), '[]'::jsonb) into participants
  from public.club_quiz_lobby_presence presence
  join public.profiles p on p.id = presence.profile_id
  join public.club_quizzes q on q.id = presence.quiz_id
  cross join lateral (select public.club_quiz_group(p.training_group) as id) g
  where presence.quiz_id = p_quiz and presence.last_seen_at > seen_at - interval '15 seconds'
    and p.active and p.approval_status = 'approved' and p.terms_accepted_at is not null
    and (p_groups is null or g.id = any(p_groups))
    and public.club_quiz_matches_audience(q.target_groups, q.target_profiles, p.id, g.id);

  return state || jsonb_build_object('lobbyParticipants', participants);
end;
$$;

revoke all on function public.club_quiz_live_lobby_state(uuid,uuid,text[],integer) from public, anon, authenticated;
grant execute on function public.club_quiz_live_lobby_state(uuid,uuid,text[],integer) to service_role;

commit;
