begin;

alter table public.club_quizzes
  add column if not exists live_round_started_at timestamptz,
  add column if not exists live_round_ends_at timestamptz
    check (live_round_ends_at is null or (live_round_started_at is not null and live_round_ends_at > live_round_started_at));

alter table public.club_quiz_answers
  add column if not exists live_speed_bonus smallint[] not null default '{}' check (cardinality(live_speed_bonus) <= 20);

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
    else
      with scores as (
        select a.profile_id, p.display_name as name, a.correct_count,
          a.correct_count * 500 + coalesce((select sum(b.value) from unnest(a.live_speed_bonus) as b(value)), 0) as points
        from public.club_quiz_answers a
        join public.profiles p on p.id = a.profile_id
        where a.quiz_id = p_quiz and (p_groups is null or a.training_group = any(p_groups))
      ), leaders as (
        select rank() over (order by points desc) as place, name, correct_count, points, profile_id
        from scores order by points desc, name, profile_id limit 10
      )
      select coalesce(jsonb_agg(jsonb_build_object('rank', place, 'name', name, 'correctCount', correct_count, 'points', points)
        order by place, name, profile_id), '[]'::jsonb) into leaderboard from leaders;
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

create or replace function public.club_quiz_live_control(p_quiz uuid, p_revision integer, p_command text, p_groups text[])
returns integer language plpgsql set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
  changed_at timestamptz;
  has_results boolean;
  limit_seconds integer;
begin
  select * into quiz from public.club_quizzes where id = p_quiz and live_mode and published_at is not null for no key update;
  if not found or (p_groups is not null and cardinality(quiz.target_groups) > 0 and not (quiz.target_groups && p_groups)) then
    raise sqlstate 'PT404' using message = 'Livequizet är inte tillgängligt.';
  end if;
  if quiz.revision is distinct from p_revision or quiz.closed_at is not null then
    raise sqlstate 'PT409' using message = 'Livequizet har ändrats. Vyn uppdateras.';
  end if;

  changed_at := clock_timestamp();
  has_results := quiz.live_revealed or coalesce(quiz.live_round_ends_at <= changed_at, false);
  if p_command = 'next' and (quiz.live_round = -1 or has_results) and quiz.live_round < quiz.question_count - 1 then
    quiz.live_round := quiz.live_round + 1;
    quiz.live_revealed := false;
    limit_seconds := nullif((quiz.questions->quiz.live_round->>'timeLimitSeconds')::integer, 0);
    quiz.live_round_started_at := changed_at;
    quiz.live_round_ends_at := case when limit_seconds is not null then changed_at + make_interval(secs => limit_seconds) end;
  elsif p_command = 'reveal' and quiz.live_round >= 0 and not quiz.live_revealed then
    quiz.live_revealed := true;
  elsif p_command = 'finish' and quiz.live_round = quiz.question_count - 1 and has_results then
    quiz.closed_at := greatest(changed_at, quiz.published_at);
  else
    raise sqlstate 'PT409' using message = 'Det steget är inte tillgängligt just nu.';
  end if;

  update public.club_quizzes set live_round = quiz.live_round, live_revealed = quiz.live_revealed,
    live_round_started_at = quiz.live_round_started_at, live_round_ends_at = quiz.live_round_ends_at,
    closed_at = quiz.closed_at, revision = quiz.revision + 1, updated_at = changed_at
  where id = p_quiz returning revision into quiz.revision;
  return quiz.revision;
end;
$$;

create or replace function public.club_quiz_live_vote(p_quiz uuid, p_profile uuid, p_round integer, p_choice smallint, p_groups text[])
returns smallint language plpgsql set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
  profile_group text;
  answers smallint[];
  bonuses smallint[];
  saved_choice smallint;
  correct integer;
  bonus smallint := 0;
  answered_at timestamptz;
begin
  -- Keep the round open for the duration of a vote without serializing other voters.
  select * into quiz from public.club_quizzes where id = p_quiz and live_mode and published_at is not null for share;
  if not found then
    raise sqlstate 'PT404' using message = 'Livequizet är inte tillgängligt.';
  end if;
  select public.club_quiz_group(training_group) into profile_group from public.profiles
  where id = p_profile and active and approval_status = 'approved' and terms_accepted_at is not null for share;
  if not found or (p_groups is not null and not coalesce(profile_group = any(p_groups), false))
    or not public.club_quiz_matches_audience(quiz.target_groups, quiz.target_profiles, p_profile, profile_group) then
    raise sqlstate 'PT404' using message = 'Livequizet är inte tillgängligt.';
  end if;
  if p_round is null or p_choice is null or p_round < 0 or p_round >= quiz.question_count
    or p_choice < 0 or p_choice >= jsonb_array_length(quiz.questions->p_round->'options') then
    raise sqlstate 'PT400' using message = 'Välj ett giltigt svar på frågan.';
  end if;

  answered_at := clock_timestamp();
  if quiz.closed_at is null and quiz.live_round = p_round and not quiz.live_revealed
    and (quiz.live_round_ends_at is null or answered_at < quiz.live_round_ends_at) then
    answers := array_fill(null::smallint, array[quiz.question_count]);
    bonuses := answers;
    answers[p_round + 1] := p_choice;
    correct := (p_choice = (quiz.questions->p_round->>'correctIndex')::integer)::integer;
    if correct = 1 and quiz.live_round_ends_at is not null then
      bonus := round(500 * least(1, extract(epoch from quiz.live_round_ends_at - answered_at)
        / extract(epoch from quiz.live_round_ends_at - quiz.live_round_started_at)));
    end if;
    bonuses[p_round + 1] := bonus;
    insert into public.club_quiz_answers as a
      (quiz_id, profile_id, training_group, answer_indices, correct_count, live_speed_bonus, submitted_at)
      values (p_quiz, p_profile, profile_group, answers, correct, bonuses, answered_at)
      on conflict (quiz_id, profile_id) do update
        set answer_indices[p_round + 1] = p_choice,
          correct_count = a.correct_count + excluded.correct_count,
          live_speed_bonus[p_round + 1] = bonus
        where a.answer_indices[p_round + 1] is null;
  end if;

  select a.answer_indices[p_round + 1] into saved_choice
  from public.club_quiz_answers a where a.quiz_id = p_quiz and a.profile_id = p_profile;
  if saved_choice = p_choice then return saved_choice; end if;
  if saved_choice is not null then raise sqlstate 'PT409' using message = 'Ditt svar är redan inskickat.'; end if;
  if quiz.live_round = p_round and quiz.live_round_ends_at <= answered_at then
    raise sqlstate 'PT409' using message = 'Tiden för frågan har gått ut.';
  end if;
  raise sqlstate 'PT409' using message = 'Frågan tar inte längre emot svar.';
end;
$$;

revoke all on function public.club_quiz_live_state(uuid,uuid,text[],integer), public.club_quiz_live_control(uuid,integer,text,text[]),
  public.club_quiz_live_vote(uuid,uuid,integer,smallint,text[]) from public, anon, authenticated;
grant execute on function public.club_quiz_live_state(uuid,uuid,text[],integer), public.club_quiz_live_control(uuid,integer,text,text[]),
  public.club_quiz_live_vote(uuid,uuid,integer,smallint,text[]) to service_role;

commit;
