-- The publication trigger from 193 already handles each studio kind.
-- Level receipts live inside the career's versioned training_state.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check
    check (kind in ('technique','shop','tour','goals','energy','records','special','levels'));
notify pgrst, 'reload schema';
commit;
