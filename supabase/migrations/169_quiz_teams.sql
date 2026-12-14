begin;

alter table public.club_quizzes add column if not exists custom_teams jsonb;

-- Keep club membership for access checks. Only the scoreboard uses the temporary teams.
create or replace function public.club_quiz_team_scores(p_quiz uuid, p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with competition as (
    select id, custom_teams, live_mode from public.club_quizzes
    where id = p_quiz and questions->0->>'kind' = 'team'
  ), assignments as (
    select member.id::uuid as profile_id, team.position::text as team_id, team.item->>'name' as name
    from competition q
    cross join lateral jsonb_array_elements(q.custom_teams) with ordinality team(item,position)
    cross join lateral jsonb_array_elements_text(team.item->'members') member(id)
  ), scores as (
    select coalesce(t.team_id,a.training_group) as id, t.name,
      a.correct_count, case when q.live_mode then a.correct_count * 500 +
        coalesce((select sum(bonus) from unnest(a.live_speed_bonus) bonus),0) end as points
    from competition q
    join public.club_quiz_answers a on a.quiz_id=q.id
    left join assignments t on t.profile_id=a.profile_id
    where (q.custom_teams is null or t.team_id is not null)
      and (p_groups is null or a.training_group=any(p_groups))
  ), totals as (
    select id, name, count(*) as members, sum(correct_count) as correct, sum(points) as points
    from scores group by id, name
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(t)) order by id),'[]'::jsonb) from totals t;
$$;
revoke all on function public.club_quiz_team_scores(uuid,text[]) from public, anon, authenticated;
grant execute on function public.club_quiz_team_scores(uuid,text[]) to service_role;

create or replace function public.club_quiz_results(p_quiz uuid, p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with submissions as materialized (
    select answer_indices, correct_count, training_group, text_answers from public.club_quiz_answers
    where quiz_id = p_quiz and (p_groups is null or training_group = any(p_groups))
  ), votes as (
    select a.position, a.choice, count(*) as amount
    from submissions s cross join lateral unnest(s.answer_indices) with ordinality a(choice, position)
    group by a.position, a.choice
  ), per_question as (
    select q.position, jsonb_agg(coalesce(v.amount, 0) order by o.position) as counts
    from public.club_quizzes quiz
    cross join lateral jsonb_array_elements(quiz.questions) with ordinality q(question, position)
    cross join lateral jsonb_array_elements(q.question->'options') with ordinality o(option, position)
    left join votes v on v.position = q.position and v.choice = o.position - 1
    where quiz.id = p_quiz
    group by q.position
  ), written as (
    select a.position, case when quiz.questions->0->>'kind' = 'cloud' then lower(a.value) else a.value end as value
    from submissions s cross join lateral unnest(s.text_answers) with ordinality a(value, position)
    join public.club_quizzes quiz on quiz.id = p_quiz
  ), frequencies as (
    select position, value, count(*) as amount from written group by position, value
  ), answers as (
    select position, jsonb_agg(jsonb_build_object('text', value, 'count', amount) order by amount desc, value) as items
    from frequencies group by position
  )
  select jsonb_build_object(
    'respondents', (select count(*) from submissions),
    'correctTotal', (select coalesce(sum(correct_count), 0) from submissions),
    'counts', (select coalesce(jsonb_agg(counts order by position), '[]'::jsonb) from per_question)
  ) || case (select questions->0->>'kind' from public.club_quizzes where id = p_quiz)
    when 'team' then jsonb_build_object('teams', public.club_quiz_team_scores(p_quiz,p_groups))
    when 'cloud' then jsonb_build_object('texts', coalesce((select jsonb_agg(items order by position) from answers), '[]'::jsonb))
    when 'open' then jsonb_build_object('texts', coalesce((select jsonb_agg(items order by position) from answers), '[]'::jsonb))
    else '{}'::jsonb end;
$$;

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
    elsif quiz.questions->0->>'kind' is distinct from 'team' and not coalesce(quiz.anonymous_results, false) then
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
    'counts', case when phase = 'results' then counts end, 'leaderboard', leaderboard)
    || case when p_profile is null and phase in ('results','finished') and quiz.questions->0->>'kind' = 'team'
      then jsonb_build_object('teams', public.club_quiz_team_scores(p_quiz,p_groups)) else '{}'::jsonb end;
end;
$$;

commit;
