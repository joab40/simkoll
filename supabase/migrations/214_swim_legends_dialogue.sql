-- Store reviewed game dialogue alongside the other versioned studio settings.
-- SQL 193 already publishes only approved snapshots. No player data or new grants.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check
    check (kind in ('technique','shop','tour','goals','energy','records','special','levels','gym','dialogue'));
notify pgrst, 'reload schema';
commit;
