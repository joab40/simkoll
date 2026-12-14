begin;

alter table public.club_quiz_answers add column if not exists text_answers text[];

-- The first question carries the activity kind. Older quizzes have no kind.
create or replace function public.club_quiz_library(p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(list) order by list.closed_at desc nulls first, list.updated_at desc, list.id), '[]'::jsonb)
  from (
    select id, title, target_groups, cardinality(target_profiles) as target_count, question_count, revision,
      published_at, closed_at, updated_at, live_mode, questions->0->>'kind' as kind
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
    select q.id, q.title, q.question_count, q.published_at, q.closed_at, q.live_mode, q.questions->0->>'kind' as kind, a.submitted_at,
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

create or replace function public.club_quiz_submit_text(p_quiz uuid, p_profile uuid, p_answers text[], p_groups text[])
returns timestamptz language plpgsql set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
  submission public.club_quiz_answers;
  profile_group text;
  kind text;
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

  kind := quiz.questions->0->>'kind';
  if kind is null or kind not in ('cloud','open') or cardinality(p_answers) is distinct from quiz.question_count
    or array_ndims(p_answers) <> 1 or exists (
      select 1 from unnest(p_answers) a where a is null or btrim(a) = ''
        or char_length(a) > (case when kind = 'cloud' then 28 else 320 end)
        or (kind = 'cloud' and a ~ '[[:space:]]')
    ) then
    raise sqlstate 'PT400' using message = 'Kontrollera dina svar. Ange ett enda ord per fråga i ordmoln.';
  end if;
  if quiz.closed_at is null then
    insert into public.club_quiz_answers(quiz_id, profile_id, training_group, answer_indices, correct_count, text_answers)
      values (p_quiz, p_profile, profile_group, array_fill(null::smallint, array[quiz.question_count]), 0, p_answers)
      on conflict (quiz_id, profile_id) do nothing;
  end if;

  select * into submission from public.club_quiz_answers where quiz_id = p_quiz and profile_id = p_profile;
  if found and submission.text_answers = p_answers then
    return submission.submitted_at;
  end if;
  if found then
    raise sqlstate 'PT409' using message = 'Dina svar är redan inskickade.';
  end if;
  raise sqlstate 'PT409' using message = 'Tränaren har stängt quizet.';
end;
$$;

revoke all on function public.club_quiz_submit_text(uuid,uuid,text[],text[]) from public, anon, authenticated;
grant execute on function public.club_quiz_submit_text(uuid,uuid,text[],text[]) to service_role;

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
  ), teams as (
    select training_group as id, count(*) as members, sum(correct_count) as correct
    from submissions group by training_group
  )
  select jsonb_build_object(
    'respondents', (select count(*) from submissions),
    'correctTotal', (select coalesce(sum(correct_count), 0) from submissions),
    'counts', (select coalesce(jsonb_agg(counts order by position), '[]'::jsonb) from per_question)
  ) || case (select questions->0->>'kind' from public.club_quizzes where id = p_quiz)
    when 'team' then jsonb_build_object('teams', coalesce((select jsonb_agg(to_jsonb(t)) from teams t), '[]'::jsonb))
    when 'cloud' then jsonb_build_object('texts', coalesce((select jsonb_agg(items order by position) from answers), '[]'::jsonb))
    when 'open' then jsonb_build_object('texts', coalesce((select jsonb_agg(items order by position) from answers), '[]'::jsonb))
    else '{}'::jsonb end;
$$;

commit;
