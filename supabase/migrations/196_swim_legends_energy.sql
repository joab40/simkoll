-- After 195. Start daily credit on rollout or career creation, never earlier.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check check (kind in ('technique','shop','tour','goals','energy'));
alter table public.swim_legends_players
  add column if not exists energy_since date not null default (now() at time zone 'Europe/Stockholm')::date;

-- One row per outstanding week. Check eligibility at source so that diary
-- text, check-in details, quiz answers and scores never leave the database.
create or replace function public.swim_legends_energy_weeks(
  p_profile_id uuid, p_group_id text, p_from date, p_daily_from date, p_today date, p_defaults jsonb
) returns table (
  week_start date, daily_energy integer, rules jsonb,
  planning boolean, diary boolean, reflection boolean, quiz boolean, recovery boolean
) language sql stable security invoker set search_path = '' as $$
  with days as (
    select p_from + n as d from generate_series(0,p_today-p_from) n
  ), rates as (
    select d, date_trunc('week',d::timestamp)::date as monday,
      coalesce((select s.payload from public.swim_legends_studio s
        where s.kind='energy' and s.published
          and s.created_at < ((d+1)::timestamp at time zone 'Europe/Stockholm')
        order by s.revision desc limit 1),p_defaults) as config
    from days
  ), weeks as (
    select monday, max(d) as last_day,
      sum(case when d>=p_daily_from then (config->>'daily')::integer else 0 end)::integer as amount,
      (array_agg(config order by d desc))[1] as config
    from rates group by monday
  )
  select w.monday, w.amount, w.config,
    exists (select 1 from public.point_events e where e.profile_id=p_profile_id
      and e.event_type='planning_weekly_goal'
      and e.source_key='planning:'||p_profile_id::text||':'||to_char(w.monday,'YYYY-MM-DD'))
    or (select count(distinct p.planned_date) from public.planned_training_sessions p
      where p.profile_id=p_profile_id and p.week_start=w.monday
        and p.personal_details->>'wasPlanned' is distinct from 'false') >= 3,
    exists (select 1 from public.responses r where r.profile_id=p_profile_id
      and r.day_type='after' and r.activity_date between w.monday and w.last_day),
    exists (select 1 from public.training_diary_reflections f where f.profile_id=p_profile_id
      and f.activity_date between w.monday and w.last_day
      and (f.what_worked ~ '[^[:space:]]' or f.next_time ~ '[^[:space:]]')),
    exists (select 1 from public.club_quiz_answers a join public.club_quizzes q on q.id=a.quiz_id
      where a.profile_id=p_profile_id and coalesce(q.questions->0->>'kind','knowledge') in ('knowledge','team')
      and a.submitted_at >= (w.monday::timestamp at time zone 'Europe/Stockholm')
      and a.submitted_at < ((w.last_day+1)::timestamp at time zone 'Europe/Stockholm')),
    exists (select 1 from public.responses r where r.profile_id=p_profile_id
      and r.day_type='rest' and r.activity_date between w.monday and w.last_day)
    or exists (select 1 from public.planning_week_types t where t.group_id=p_group_id
      and t.week_start=w.monday and t.week_type in ('rest','recovery'))
  from weeks w order by w.monday
$$;
revoke all on function public.swim_legends_energy_weeks(uuid,text,date,date,date,jsonb) from public,anon,authenticated;
grant execute on function public.swim_legends_energy_weeks(uuid,text,date,date,date,jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
