begin;

alter table public.club_quizzes
  add column if not exists live_mode boolean not null default false,
  add column if not exists live_round integer not null default -1 check (live_round >= -1 and live_round < question_count),
  add column if not exists live_revealed boolean not null default false;

create or replace function public.club_quiz_library(p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(list) order by list.closed_at desc nulls first, list.updated_at desc, list.id), '[]'::jsonb)
  from (
    select id, title, target_groups, cardinality(target_profiles) as target_count, question_count, revision,
      published_at, closed_at, updated_at, live_mode
    from public.club_quizzes
    where p_groups is null or cardinality(target_groups) = 0 or target_groups && p_groups
    order by closed_at desc nulls first, updated_at desc, id
    limit 100
  ) list;
$$;

create or replace function public.club_quiz_cards(p_profile uuid, p_group text)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(cards) order by cards.rank, greatest(cards.reminder_at, cards.published_at) desc, cards.id), '[]'::jsonb)
  from (
    select q.id, q.title, q.question_count, q.published_at, q.closed_at, q.live_mode, a.submitted_at,
      r.id as reminder_id, r.created_at as reminder_at,
      case when q.closed_at is not null then 2 when q.live_mode then -1 when a.submitted_at is not null then 1 else 0 end as rank
    from public.club_quizzes q
    left join public.club_quiz_answers a on a.quiz_id = q.id and a.profile_id = p_profile
    left join lateral (
      select b.id, b.created_at from public.club_quiz_reminders b
      join public.club_quiz_reminder_recipients r on r.reminder_id = b.id
      where b.quiz_id = q.id and r.profile_id = p_profile
      order by b.created_at desc, b.id
      limit 1
    ) r on a.submitted_at is null and q.closed_at is null
    where q.published_at is not null
      and public.club_quiz_matches_audience(q.target_groups, q.target_profiles, p_profile, p_group)
      and (q.closed_at is null or (a.submitted_at is not null and q.closed_at >= now() - interval '30 days'))
    order by rank, greatest(r.created_at, q.published_at) desc, q.id
    limit 24
  ) cards;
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
  participated boolean;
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
    when quiz.live_revealed then 'results' else 'question' end;
  if phase = 'finished' and p_profile is not null then
    participated := exists (select 1 from public.club_quiz_answers a where a.quiz_id = p_quiz and a.profile_id = p_profile);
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
      select a.answer_indices[quiz.live_round + 1] into choice
      from public.club_quiz_answers a where a.quiz_id = p_quiz and a.profile_id = p_profile;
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
    'choice', choice, 'responseCount', response_count, 'participated', participated,
    'counts', case when phase = 'results' then counts end);
end;
$$;

create or replace function public.club_quiz_live_control(p_quiz uuid, p_revision integer, p_command text, p_groups text[])
returns integer language plpgsql set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
begin
  select * into quiz from public.club_quizzes where id = p_quiz and live_mode and published_at is not null for no key update;
  if not found or (p_groups is not null and cardinality(quiz.target_groups) > 0 and not (quiz.target_groups && p_groups)) then
    raise sqlstate 'PT404' using message = 'Livequizet är inte tillgängligt.';
  end if;
  if quiz.revision is distinct from p_revision or quiz.closed_at is not null then
    raise sqlstate 'PT409' using message = 'Livequizet har ändrats. Vyn uppdateras.';
  end if;

  if p_command = 'next' and (quiz.live_round = -1 or quiz.live_revealed) and quiz.live_round < quiz.question_count - 1 then
    quiz.live_round := quiz.live_round + 1;
    quiz.live_revealed := false;
  elsif p_command = 'reveal' and quiz.live_round >= 0 and not quiz.live_revealed then
    quiz.live_revealed := true;
  elsif p_command = 'finish' and quiz.live_round = quiz.question_count - 1 and quiz.live_revealed then
    quiz.closed_at := greatest(clock_timestamp(), quiz.published_at);
  else
    raise sqlstate 'PT409' using message = 'Det steget är inte tillgängligt just nu.';
  end if;

  update public.club_quizzes set live_round = quiz.live_round, live_revealed = quiz.live_revealed,
    closed_at = quiz.closed_at, revision = quiz.revision + 1, updated_at = clock_timestamp()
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
  saved_choice smallint;
  correct integer;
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

  if quiz.closed_at is null and quiz.live_round = p_round and not quiz.live_revealed then
    answers := array_fill(null::smallint, array[quiz.question_count]);
    answers[p_round + 1] := p_choice;
    correct := (p_choice = (quiz.questions->p_round->>'correctIndex')::integer)::integer;
    insert into public.club_quiz_answers as a (quiz_id, profile_id, training_group, answer_indices, correct_count)
      values (p_quiz, p_profile, profile_group, answers, correct)
      on conflict (quiz_id, profile_id) do update
        set answer_indices[p_round + 1] = p_choice, correct_count = a.correct_count + excluded.correct_count
        where a.answer_indices[p_round + 1] is null;
  end if;

  select a.answer_indices[p_round + 1] into saved_choice
  from public.club_quiz_answers a where a.quiz_id = p_quiz and a.profile_id = p_profile;
  if saved_choice = p_choice then return saved_choice; end if;
  if saved_choice is not null then raise sqlstate 'PT409' using message = 'Ditt svar är redan inskickat.'; end if;
  raise sqlstate 'PT409' using message = 'Frågan tar inte längre emot svar.';
end;
$$;

create or replace function public.club_quiz_submit(p_quiz uuid, p_profile uuid, p_answers smallint[], p_groups text[])
returns timestamptz language plpgsql set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
  submission public.club_quiz_answers;
  profile_group text;
  correct integer;
begin
  select * into quiz from public.club_quizzes where id = p_quiz and published_at is not null for share;
  if not found then
    raise sqlstate 'PT404' using message = 'Quizet är inte tillgängligt.';
  end if;

  select public.club_quiz_group(training_group) into profile_group from public.profiles
  where id = p_profile and active and approval_status = 'approved' and terms_accepted_at is not null
  for share;
  if not found or (p_groups is not null and not coalesce(profile_group = any(p_groups), false))
    or not public.club_quiz_matches_audience(quiz.target_groups, quiz.target_profiles, p_profile, profile_group) then
    raise sqlstate 'PT404' using message = 'Quizet är inte tillgängligt.';
  end if;

  if quiz.live_mode then raise sqlstate 'PT409' using message = 'Det här quizet besvaras en fråga i taget.'; end if;

  if quiz.closed_at is null then
    if cardinality(p_answers) is distinct from quiz.question_count
      or exists (
        select 1 from jsonb_array_elements(quiz.questions) with ordinality q(question, position)
        join unnest(p_answers) with ordinality a(choice, position) using (position)
        where a.choice is null or a.choice < 0 or a.choice >= jsonb_array_length(q.question->'options')
      ) then
      raise sqlstate 'PT400' using message = 'Välj ett giltigt svar på varje fråga.';
    end if;

    select count(*) into correct from jsonb_array_elements(quiz.questions) with ordinality q(question, position)
    join unnest(p_answers) with ordinality a(choice, position) using (position)
    where a.choice = (q.question->>'correctIndex')::integer;

    insert into public.club_quiz_answers(quiz_id, profile_id, training_group, answer_indices, correct_count)
      values (p_quiz, p_profile, profile_group, p_answers, correct)
      on conflict (quiz_id, profile_id) do nothing;
  end if;

  select * into submission from public.club_quiz_answers where quiz_id = p_quiz and profile_id = p_profile;
  if found and submission.answer_indices = p_answers then
    return submission.submitted_at;
  end if;
  if found then
    raise sqlstate 'PT409' using message = 'Dina svar är redan inskickade.';
  end if;
  raise sqlstate 'PT409' using message = 'Tränaren har stängt quizet.';
end;
$$;

revoke all on function public.club_quiz_live_state(uuid,uuid,text[],integer), public.club_quiz_live_control(uuid,integer,text,text[]),
  public.club_quiz_live_vote(uuid,uuid,integer,smallint,text[]) from public, anon, authenticated;
grant execute on function public.club_quiz_live_state(uuid,uuid,text[],integer), public.club_quiz_live_control(uuid,integer,text,text[]),
  public.club_quiz_live_vote(uuid,uuid,integer,smallint,text[]) to service_role;

commit;
