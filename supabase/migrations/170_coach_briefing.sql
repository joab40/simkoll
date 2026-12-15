-- Optional, device-specific digest. Existing devices remain opted out.
alter table public.push_subscriptions
  add column if not exists briefing_groups text[] not null default '{}',
  add column if not exists briefing_sent date;

create or replace view public.coach_last_activity with (security_invoker = true) as
select p.id as profile_id,
       (max(a.last_seen_at) at time zone 'Europe/Stockholm')::date as last_active
from public.profiles p
left join public.profile_daily_activity a on a.profile_id = p.id
where p.active and p.approval_status = 'approved' and not p.is_test_profile
group by p.id;
revoke all on public.coach_last_activity from public, anon, authenticated;
grant select on public.coach_last_activity to service_role;
