-- Special training uses the existing versioned studio and atomic publication trigger.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check
    check (kind in ('technique','shop','tour','goals','energy','records','special'));
notify pgrst, 'reload schema';
commit;
