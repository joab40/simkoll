begin;

-- Only explicitly selected club strength sessions get a slot on responses.
-- Leave earlier unassigned, programme and personal answers untouched.
alter table public.responses add column if not exists scheduled_session jsonb;
alter table public.responses drop constraint if exists responses_workout_reference_check;
alter table public.responses add constraint responses_workout_reference_check check (
  workout_reference is null or workout_reference ~ '^(workout|plan):[0-9a-fA-F-]{36}$'
  or workout_reference ~ '^calendar:[0-9a-f]{64}$'
);
alter table public.responses drop constraint if exists responses_session_slot_check;
alter table public.responses add constraint responses_session_slot_check check (
  session_slot is null or session_slot in ('morning_swim','afternoon_swim')
  or (personal_session_id is not null and session_slot = 'extra_' || personal_session_id::text)
  or (session_slot = 'strength' and activity_type is not distinct from 'strength'
      and day_type in ('before','after') and competition is not true and personal_session_id is null
      and workout_reference is not null and workout_reference ~ '^(plan|calendar):')
);

-- The existing unique key (profile, date, slot) isolates attendance changes.
alter table public.session_attendance drop constraint if exists session_attendance_slot_check;
alter table public.session_attendance add constraint session_attendance_slot_check
  check (session_slot in ('morning_swim','afternoon_swim','strength'));

notify pgrst, 'reload schema';
commit;
