begin;

create table if not exists public.club_quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  target_groups text[] not null default '{}' check (cardinality(target_groups) <= 100),
  questions jsonb not null check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) between 1 and 20),
  question_count integer generated always as (jsonb_array_length(questions)) stored,
  revision integer not null default 1 check (revision > 0),
  created_by uuid references public.coach_accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  closed_at timestamptz,
  check (closed_at is null or (published_at is not null and closed_at >= published_at))
);

create index if not exists club_quizzes_published on public.club_quizzes (published_at desc, id)
  where published_at is not null;

create table if not exists public.club_quiz_answers (
  quiz_id uuid not null references public.club_quizzes(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  training_group text,
  answer_indices smallint[] not null check (cardinality(answer_indices) between 1 and 20),
  correct_count integer not null check (correct_count between 0 and cardinality(answer_indices)),
  submitted_at timestamptz not null default clock_timestamp(),
  primary key (quiz_id, profile_id)
);

create index if not exists club_quiz_answers_profile on public.club_quiz_answers (profile_id, submitted_at desc);

alter table public.club_quizzes enable row level security;
alter table public.club_quiz_answers enable row level security;
revoke all on public.club_quizzes, public.club_quiz_answers from public, anon, authenticated;
grant select, insert, update, delete on public.club_quizzes, public.club_quiz_answers to service_role;

create or replace function public.club_quiz_library(p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(list) order by list.closed_at desc nulls first, list.updated_at desc, list.id), '[]'::jsonb)
  from (
    select id, title, target_groups, question_count, revision, published_at, closed_at, updated_at
    from public.club_quizzes
    where p_groups is null or cardinality(target_groups) = 0 or target_groups && p_groups
    order by closed_at desc nulls first, updated_at desc, id
    limit 100
  ) list;
$$;

create or replace function public.club_quiz_cards(p_profile uuid, p_group text)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(cards) order by cards.rank, cards.published_at desc, cards.id), '[]'::jsonb)
  from (
    select q.id, q.title, q.question_count, q.published_at, q.closed_at, a.submitted_at,
      case when q.closed_at is not null then 2 when a.submitted_at is not null then 1 else 0 end as rank
    from public.club_quizzes q
    left join public.club_quiz_answers a on a.quiz_id = q.id and a.profile_id = p_profile
    where q.published_at is not null
      and (cardinality(q.target_groups) = 0 or p_group = any(q.target_groups))
      and (q.closed_at is null or (a.submitted_at is not null and q.closed_at >= now() - interval '30 days'))
    order by rank, q.published_at desc, q.id
    limit 24
  ) cards;
$$;

create or replace function public.club_quiz_submit(p_quiz uuid, p_profile uuid, p_answers smallint[], p_groups text[])
returns timestamptz language plpgsql set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
  submission public.club_quiz_answers;
  profile_group text;
  correct integer;
begin
  -- The shared lock orders submissions with the coach's close operation.
  select * into quiz from public.club_quizzes where id = p_quiz and published_at is not null for share;
  if not found then
    raise sqlstate 'PT404' using message = 'Quizet är inte tillgängligt.';
  end if;

  select regexp_replace(lower(btrim(training_group)), '^ungdoms? (orange|svart)$', 'ungdom_\1') into profile_group
  from public.profiles
  where id = p_profile and active and approval_status = 'approved' and terms_accepted_at is not null
  for share;
  if not found or (p_groups is not null and not coalesce(profile_group = any(p_groups), false))
    or (cardinality(quiz.target_groups) > 0 and not coalesce(profile_group = any(quiz.target_groups), false)) then
    raise sqlstate 'PT404' using message = 'Quizet är inte tillgängligt.';
  end if;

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

create or replace function public.club_quiz_results(p_quiz uuid, p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with submissions as materialized (
    select answer_indices, correct_count from public.club_quiz_answers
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
  )
  select jsonb_build_object(
    'respondents', (select count(*) from submissions),
    'correctTotal', (select coalesce(sum(correct_count), 0) from submissions),
    'counts', (select coalesce(jsonb_agg(counts order by position), '[]'::jsonb) from per_question)
  );
$$;

revoke all on function public.club_quiz_library(text[]), public.club_quiz_cards(uuid,text), public.club_quiz_submit(uuid,uuid,smallint[],text[]),
  public.club_quiz_results(uuid,text[]) from public, anon, authenticated;
grant execute on function public.club_quiz_library(text[]), public.club_quiz_cards(uuid,text), public.club_quiz_submit(uuid,uuid,smallint[],text[]),
  public.club_quiz_results(uuid,text[]) to service_role;

commit;
