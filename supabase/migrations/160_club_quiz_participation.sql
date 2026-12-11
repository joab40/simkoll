begin;

-- NULL keeps existing club and group quizzes open to the whole audience.
alter table public.club_quizzes add column if not exists target_profiles uuid[]
  check (target_profiles is null or (cardinality(target_groups) > 0 and cardinality(target_profiles) between 1 and 10000));

create table if not exists public.club_quiz_reminders (
  id uuid primary key,
  quiz_id uuid not null references public.club_quizzes(id) on delete cascade,
  created_by uuid references public.coach_accounts(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

create table if not exists public.club_quiz_reminder_recipients (
  reminder_id uuid not null references public.club_quiz_reminders(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  primary key (reminder_id, profile_id)
);

create index if not exists club_quiz_reminders_quiz on public.club_quiz_reminders (quiz_id, created_at desc, id);
create index if not exists club_quiz_reminder_recipients_profile on public.club_quiz_reminder_recipients (profile_id, reminder_id);

create table if not exists public.club_quiz_images (
  id uuid primary key,
  coach_id uuid references public.coach_accounts(id) on delete set null,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

alter table public.club_quiz_reminders enable row level security;
alter table public.club_quiz_reminder_recipients enable row level security;
alter table public.club_quiz_images enable row level security;
revoke all on public.club_quiz_reminders, public.club_quiz_reminder_recipients, public.club_quiz_images from public, anon, authenticated;
grant select, insert on public.club_quiz_reminders, public.club_quiz_reminder_recipients, public.club_quiz_images to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('club-quiz-images', 'club-quiz-images', false, 3000000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.club_quiz_group(p_group text)
returns text language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(lower(btrim(p_group)), '^ungdoms? (orange|svart)$', 'ungdom_\1');
$$;

create or replace function public.club_quiz_matches_audience(p_groups text[], p_targets uuid[], p_id uuid, p_group text)
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select (cardinality(p_groups) = 0 or coalesce(p_group = any(p_groups), false))
    and (p_targets is null or coalesce(p_id = any(p_targets), false));
$$;

create or replace function public.club_quiz_people(p_groups text[], p_profiles uuid[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name, 'emoji', p.emoji,
    'group', public.club_quiz_group(p.training_group))), '[]'::jsonb)
  from public.profiles p
  where p.active and p.approval_status = 'approved' and p.terms_accepted_at is not null
    and (p_groups is null or public.club_quiz_group(p.training_group) = any(p_groups))
    and (p_profiles is null or p.id = any(p_profiles));
$$;

create or replace function public.club_quiz_members(p_quiz uuid, p_groups text[])
returns table (profile_id uuid, display_name text, emoji text, training_group text, submitted_at timestamptz)
language sql stable set search_path = public, pg_temp as $$
  -- Submitted answers keep the group they were recorded in, even after a profile moves.
  select p.id, p.display_name, p.emoji, a.training_group, a.submitted_at
  from public.club_quiz_answers a
  join public.profiles p on p.id = a.profile_id
  where a.quiz_id = p_quiz and (p_groups is null or a.training_group = any(p_groups))
  union all
  select p.id, p.display_name, p.emoji, g.id, null
  from public.club_quizzes q
  cross join public.profiles p
  cross join lateral (select public.club_quiz_group(p.training_group) as id) g
  where q.id = p_quiz and q.published_at is not null and q.closed_at is null
    and p.active and p.approval_status = 'approved' and p.terms_accepted_at is not null
    and (p_groups is null or g.id = any(p_groups))
    and public.club_quiz_matches_audience(q.target_groups, q.target_profiles, p.id, g.id)
    and not exists (select 1 from public.club_quiz_answers a where a.quiz_id = q.id and a.profile_id = p.id);
$$;

create or replace function public.club_quiz_roster(p_quiz uuid, p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.profile_id, 'name', m.display_name, 'emoji', m.emoji,
    'group', m.training_group, 'submittedAt', m.submitted_at, 'remindedAt', r.created_at)), '[]'::jsonb)
  from public.club_quiz_members(p_quiz, p_groups) m
  left join lateral (
    select max(b.created_at) as created_at
    from public.club_quiz_reminders b
    join public.club_quiz_reminder_recipients r on r.reminder_id = b.id
    where b.quiz_id = p_quiz and r.profile_id = m.profile_id
  ) r on m.submitted_at is null;
$$;

create or replace function public.club_quiz_remind(p_quiz uuid, p_id uuid, p_actor uuid, p_groups text[])
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  quiz public.club_quizzes;
  batch public.club_quiz_reminders;
  recipients integer;
begin
  -- Serialize recipient selection with submissions and closing the quiz.
  select * into quiz from public.club_quizzes where id = p_quiz and published_at is not null for no key update;
  if not found or (p_groups is not null and cardinality(quiz.target_groups) > 0 and not (quiz.target_groups && p_groups)) then
    raise sqlstate 'PT404' using message = 'Quizet är inte tillgängligt.';
  end if;

  select * into batch from public.club_quiz_reminders where id = p_id;
  if found then
    if batch.quiz_id <> p_quiz or batch.created_by is distinct from p_actor then
      raise sqlstate 'PT409' using message = 'Påminnelsen har redan registrerats.';
    end if;
    select count(*) into recipients from public.club_quiz_reminder_recipients where reminder_id = p_id;
    return jsonb_build_object('count', recipients, 'created', false);
  end if;
  if quiz.closed_at is not null then
    raise sqlstate 'PT409' using message = 'Quizet är avslutat.';
  end if;
  insert into public.club_quiz_reminders(id, quiz_id, created_by) values (p_id, p_quiz, p_actor)
    on conflict (id) do nothing;
  if not found then
    raise sqlstate 'PT409' using message = 'Påminnelsen har redan registrerats.';
  end if;
  insert into public.club_quiz_reminder_recipients(reminder_id, profile_id)
    select p_id, m.profile_id from public.club_quiz_members(p_quiz, p_groups) m where m.submitted_at is null;
  get diagnostics recipients = row_count;
  return jsonb_build_object('count', recipients, 'created', true);
end;
$$;

create or replace function public.club_quiz_push_devices(p_quiz uuid, p_groups text[], p_reminder uuid)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'profile_id', s.profile_id, 'subscription', s.subscription)), '[]'::jsonb)
  from public.club_quiz_members(p_quiz, p_groups) m
  join public.push_subscriptions s on s.profile_id = m.profile_id and s.coach_messages
  where m.submitted_at is null and (p_reminder is null or exists (
    select 1 from public.club_quiz_reminders b
    join public.club_quiz_reminder_recipients r on r.reminder_id = b.id
    where b.id = p_reminder and b.quiz_id = p_quiz and r.profile_id = m.profile_id
  ));
$$;

create or replace function public.club_quiz_library(p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(list) order by list.closed_at desc nulls first, list.updated_at desc, list.id), '[]'::jsonb)
  from (
    select id, title, target_groups, cardinality(target_profiles) as target_count, question_count, revision, published_at, closed_at, updated_at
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
    select q.id, q.title, q.question_count, q.published_at, q.closed_at, a.submitted_at,
      r.id as reminder_id, r.created_at as reminder_at,
      case when q.closed_at is not null then 2 when a.submitted_at is not null then 1 else 0 end as rank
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

revoke all on function public.club_quiz_group(text), public.club_quiz_matches_audience(text[],uuid[],uuid,text),
  public.club_quiz_people(text[],uuid[]), public.club_quiz_members(uuid,text[]), public.club_quiz_roster(uuid,text[]),
  public.club_quiz_remind(uuid,uuid,uuid,text[]), public.club_quiz_push_devices(uuid,text[],uuid) from public, anon, authenticated;
grant execute on function public.club_quiz_group(text), public.club_quiz_matches_audience(text[],uuid[],uuid,text),
  public.club_quiz_people(text[],uuid[]), public.club_quiz_members(uuid,text[]), public.club_quiz_roster(uuid,text[]),
  public.club_quiz_remind(uuid,uuid,uuid,text[]), public.club_quiz_push_devices(uuid,text[],uuid) to service_role;

commit;
