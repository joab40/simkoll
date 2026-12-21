-- Vila / ledigt is a group week label. Existing plans and attendance stay intact.
begin;

alter table public.planning_week_types
  drop constraint if exists planning_week_types_week_type_check,
  add constraint planning_week_types_week_type_check check (
    week_type in ('regular', 'build', 'high_load', 'specific', 'pre_taper', 'taper', 'recovery', 'rest')
  );

commit;
