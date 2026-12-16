begin;

-- Keep existing coaches' menus on upgrade. New accounts start with only
-- the fixed controls until a supervisor assigns the optional menu items.
alter table public.coach_accounts add column if not exists navigation_assignment jsonb;

with defaults as (
  select coalesce((select setting_value from public.app_settings where setting_key = 'webapp'), '{}'::jsonb) as prefs
), features as (
  select unnest(array['control-panel', 'swimmers', 'flight-record', 'groups', 'workout', 'planning', 'competition-calendar', 'community', 'meeting', 'trends', 'history', 'coach-feed', 'talks', 'competition', 'workout-library', 'goals', 'programs', 'strength-programs', 'dryland-programs', 'games', 'quiz', 'rewards', 'app-feedback', 'faq', 'legal']) as feature
), snapshot as (
  select jsonb_build_object(
    'coach', jsonb_object_agg(feature, (prefs->'coach'->feature) is distinct from 'false'::jsonb),
    'overview', jsonb_object_agg(feature, feature <> 'community'
        and (prefs->'coach'->feature) is distinct from 'false'::jsonb
        and (prefs->'overview'->feature) is distinct from 'false'::jsonb),
    'overviewOrder', coalesce(prefs->'overviewOrder', '[]'::jsonb)
  ) as assignment from defaults cross join features group by prefs
)
update public.coach_accounts set navigation_assignment = snapshot.assignment
from snapshot where navigation_assignment is null and role = 'coach' and status <> 'pending';

update public.coach_accounts set navigation_assignment = '{}'::jsonb where navigation_assignment is null;
alter table public.coach_accounts alter column navigation_assignment set default '{}'::jsonb,
  alter column navigation_assignment set not null;

commit;
