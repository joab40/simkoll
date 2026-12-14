begin;

-- Null preserves the original visibility of quizzes published before this release.
alter table public.club_quizzes add column if not exists anonymous_results boolean;

create or replace function public.club_quiz_leaderboard(p_quiz uuid, p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with scores as (
    select a.profile_id, p.display_name as name, p.emoji, a.correct_count,
      a.correct_count * 500 + case when q.live_mode then
        coalesce((select sum(b.value) from unnest(a.live_speed_bonus) as b(value)), 0)
        else 0 end as points
    from public.club_quizzes q
    join public.club_quiz_answers a on a.quiz_id = q.id
    join public.profiles p on p.id = a.profile_id
    where q.id = p_quiz and q.published_at is not null and q.closed_at is not null
      and not coalesce(q.anonymous_results, not q.live_mode)
      and coalesce(q.questions->0->>'kind', 'knowledge') = 'knowledge'
      and (p_groups is null or a.training_group = any(p_groups))
  ), leaders as (
    select rank() over (order by points desc) as place, * from scores
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank', place, 'name', name, 'emoji', emoji,
      'correctCount', correct_count, 'points', points) order by place, name, profile_id), '[]'::jsonb)
  from leaders where place <= 10;
$$;

revoke all on function public.club_quiz_leaderboard(uuid,text[]) from public, anon, authenticated;
grant execute on function public.club_quiz_leaderboard(uuid,text[]) to service_role;

create or replace function public.club_quiz_live_state(p_quiz uuid, p_profile uuid, p_groups text[], p_loaded_round integer)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
  profile_group text;
  current_question jsonb;
  question jsonb;
  phase text;
  counts jsonb;
  response_count integer;
  choice smallint;
  bonus smallint;
  round_points integer;
  participated boolean;
  leaderboard jsonb;
  observed_at timestamptz := statement_timestamp();
begin
  select * into quiz from public.club_quizzes where id = p_quiz and live_mode and published_at is not null;
  if not found or (p_groups is not null and cardinality(quiz.target_groups) > 0 and not (quiz.target_groups && p_groups)) then
    raise sqlstate 'PT404' using message = 'Livequizet är inte tillgängligt.';
  end if;
  if p_profile is not null then
    select public.club_quiz_group(training_group) into profile_group from public.profiles
    where id = p_profile and active and approval_status = 'approved' and terms_accepted_at is not null;
    if not found or (p_groups is not null and not coalesce(profile_group = any(p_groups), false))
      or not public.club_quiz_matches_audience(quiz.target_groups, quiz.target_profiles, p_profile, profile_group) then
      raise sqlstate 'PT404' using message = 'Livequizet är inte tillgängligt.';
    end if;
  end if;

  phase := case when quiz.closed_at is not null then 'finished' when quiz.live_round = -1 then 'lobby'
    when quiz.live_revealed or quiz.live_round_ends_at <= observed_at then 'results' else 'question' end;
  if phase = 'finished' then
    if p_profile is not null then
      participated := exists (select 1 from public.club_quiz_answers a where a.quiz_id = p_quiz and a.profile_id = p_profile);
    elsif not coalesce(quiz.anonymous_results, false) then
      leaderboard := public.club_quiz_leaderboard(p_quiz, p_groups);
    end if;
  end if;

  if phase in ('question', 'results') then
    current_question := quiz.questions -> quiz.live_round;
    question := jsonb_build_object('prompt', current_question->'prompt', 'options', current_question->'options');
    if quiz.live_round is distinct from p_loaded_round and current_question ? 'image' then
      question := question || jsonb_build_object('image', current_question->'image');
    end if;
    if phase = 'results' then
      question := question || jsonb_build_object('correctIndex', current_question->'correctIndex',
        'explanation', current_question->'explanation');
    end if;
    if p_profile is not null then
      select a.answer_indices[quiz.live_round + 1], a.live_speed_bonus[quiz.live_round + 1] into choice, bonus
      from public.club_quiz_answers a where a.quiz_id = p_quiz and a.profile_id = p_profile;
      if phase = 'results' and choice is not null then
        round_points := case when choice = (current_question->>'correctIndex')::integer then 500 + coalesce(bonus, 0) else 0 end;
      end if;
    else
      with votes as (
        select a.answer_indices[quiz.live_round + 1] as vote, count(*) as amount
        from public.club_quiz_answers a where a.quiz_id = p_quiz
          and (p_groups is null or a.training_group = any(p_groups))
        group by vote
      )
      select jsonb_agg(coalesce(v.amount, 0) order by o.position), coalesce(sum(v.amount), 0)
      into counts, response_count
      from jsonb_array_elements(current_question->'options') with ordinality o(option, position)
      left join votes v on v.vote = o.position - 1;
    end if;
  end if;

  return jsonb_build_object('title', quiz.title, 'questionCount', quiz.question_count,
    'round', quiz.live_round, 'revision', quiz.revision, 'phase', phase, 'question', question,
    'serverNow', observed_at, 'roundStartedAt', quiz.live_round_started_at, 'roundEndsAt', quiz.live_round_ends_at,
    'choice', choice, 'responseCount', response_count, 'participated', participated, 'roundPoints', round_points,
    'counts', case when phase = 'results' then counts end, 'leaderboard', leaderboard);
end;
$$;

commit;
