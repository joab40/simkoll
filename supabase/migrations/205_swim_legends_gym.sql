-- Store private gym results in the existing player training_state.
-- The publication trigger from 193 handles the new balance settings.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check
    check (kind in ('technique','shop','tour','goals','energy','records','special','levels','gym'));
-- Leave room for four bounded series of 40 attempts in long careers.
alter table if exists public.swim_legends_players
  drop constraint if exists swim_legends_players_training_state_check,
  add constraint swim_legends_players_training_state_check
    check (jsonb_typeof(training_state) = 'object' and octet_length(training_state::text) < 49152);
notify pgrst, 'reload schema';
commit;
