-- After 194. A feedback step requires both a coach update and the swimmer's
-- matching points receipt. Never copy goal titles or feedback into the game.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check check (kind in ('technique','shop','tour','goals'));
alter table public.swim_legends_players
  add column if not exists goal_rewards jsonb not null default '{}'::jsonb;

create or replace view public.swim_legends_goal_events with (security_invoker = true) as
select e.profile_id,e.goal_id,e.kind,(e.awarded at time zone 'Europe/Stockholm')::date as day,
  (select s.payload -> e.kind from public.swim_legends_studio s
   where s.kind='goals' and s.published and s.created_at<=e.awarded
   order by s.revision desc limit 1) as bonus
from (
  select g.profile_id,g.id as goal_id,u.feedback_type as kind,min(p.created_at) as awarded
  from public.development_goals g
  join public.goal_updates u on u.goal_id=g.id and u.author_role='coach'
  join public.point_events p on p.profile_id=g.profile_id and p.points=u.points
    and p.event_type=case when u.feedback_type='goal_complete' then 'goal_complete' else 'goal_progress' end
    and p.source_key=case when u.feedback_type='goal_complete' then g.id::text else u.id::text end
  where u.feedback_type in ('progress','strong_week','milestone','goal_complete')
  group by g.profile_id,g.id,u.feedback_type
) e;
revoke all on public.swim_legends_goal_events from public,anon,authenticated;
grant select on public.swim_legends_goal_events to service_role;
notify pgrst, 'reload schema';
commit;
