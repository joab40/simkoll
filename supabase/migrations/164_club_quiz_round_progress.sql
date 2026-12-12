begin;

create or replace function public.club_quiz_live_lobby_state(p_quiz uuid, p_profile uuid, p_groups text[], p_loaded_round integer)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  state jsonb;
  quiz_open boolean;
  seen_at timestamptz;
begin
  if p_profile is not null then
    perform 1 from public.club_quizzes
    where id = p_quiz and live_mode and published_at is not null and closed_at is null
    for share;
    quiz_open := found;

    state := public.club_quiz_live_state(p_quiz, p_profile, p_groups, p_loaded_round);
    if quiz_open then
      seen_at := clock_timestamp();
      insert into public.club_quiz_lobby_presence as presence (quiz_id, profile_id, last_seen_at)
      values (p_quiz, p_profile, seen_at)
      on conflict (quiz_id, profile_id) do update set last_seen_at = excluded.last_seen_at
      where presence.last_seen_at <= excluded.last_seen_at - interval '5 seconds';
    end if;
    return state;
  end if;

  -- Read the count and the list in the same snapshot so an incoming vote
  -- cannot disappear from the waiting list before it appears in the count.
  with live as materialized (
    select public.club_quiz_live_state(p_quiz, null, p_groups, p_loaded_round) as snapshot
  )
  select case live.snapshot->>'phase'
    when 'lobby' then live.snapshot || jsonb_build_object('lobbyParticipants', people.participants)
    when 'question' then live.snapshot || jsonb_build_object('pendingParticipants', people.participants)
    else live.snapshot
  end into state
  from live
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'emoji', p.emoji)
      order by p.display_name, p.id), '[]'::jsonb) as participants
    from public.club_quiz_lobby_presence presence
    join public.profiles p on p.id = presence.profile_id
    join public.club_quizzes q on q.id = presence.quiz_id
    cross join lateral (select public.club_quiz_group(p.training_group) as id) g
    where live.snapshot->>'phase' in ('lobby', 'question')
      and presence.quiz_id = p_quiz and presence.last_seen_at > statement_timestamp() - interval '15 seconds'
      and p.active and p.approval_status = 'approved' and p.terms_accepted_at is not null
      and (p_groups is null or g.id = any(p_groups))
      and public.club_quiz_matches_audience(q.target_groups, q.target_profiles, p.id, g.id)
      and (live.snapshot->>'phase' = 'lobby' or not exists (
        select 1 from public.club_quiz_answers a
        where a.quiz_id = p_quiz and a.profile_id = p.id and a.answer_indices[q.live_round + 1] is not null
      ))
  ) people;

  return state;
end;
$$;

revoke all on function public.club_quiz_live_lobby_state(uuid,uuid,text[],integer) from public, anon, authenticated;
grant execute on function public.club_quiz_live_lobby_state(uuid,uuid,text[],integer) to service_role;

commit;
