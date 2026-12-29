begin;

-- Keep the original audience and submitted results intact. An individual
-- hide follows the existing answer and disappears with that answer.
alter table public.club_quizzes add column if not exists cards_hidden boolean not null default false
  check (not cards_hidden or closed_at is not null);
alter table public.club_quiz_answers add column if not exists card_hidden boolean not null default false;

-- Include older rounds in the coach's searchable library. Only return the
-- summary here, never questions, individual recipients or answer data.
create or replace function public.club_quiz_library(p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(list) order by list.closed_at desc nulls first, list.updated_at desc, list.id), '[]'::jsonb)
  from (
    select id, title, target_groups, cardinality(target_profiles) as target_count, question_count, revision,
      published_at, closed_at, updated_at, cards_hidden, live_mode, questions->0->>'kind' as kind
    from public.club_quizzes
    where p_groups is null or cardinality(target_groups) = 0 or target_groups && p_groups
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
    where q.published_at is not null and not q.cards_hidden and not coalesce(a.card_hidden, false)
      and public.club_quiz_matches_audience(q.target_groups, q.target_profiles, p_profile, p_group)
      and (q.closed_at is null or (a.submitted_at is not null and q.closed_at >= now() - interval '30 days'))
    order by rank, greatest(r.created_at, q.published_at) desc, q.id
    limit 24
  ) cards;
$$;

create or replace function public.club_quiz_roster(p_quiz uuid, p_groups text[])
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.profile_id, 'name', m.display_name, 'emoji', m.emoji,
    'group', m.training_group, 'submittedAt', m.submitted_at, 'cardHidden', coalesce(a.card_hidden, false), 'remindedAt', r.created_at)), '[]'::jsonb)
  from public.club_quiz_members(p_quiz, p_groups) m
  left join public.club_quiz_answers a on a.quiz_id = p_quiz and a.profile_id = m.profile_id
  left join lateral (
    select max(b.created_at) as created_at
    from public.club_quiz_reminders b
    join public.club_quiz_reminder_recipients r on r.reminder_id = b.id
    where b.quiz_id = p_quiz and r.profile_id = m.profile_id
  ) r on m.submitted_at is null;
$$;

-- CREATE OR REPLACE keeps the existing service-role-only grants.
notify pgrst, 'reload schema';
commit;
