begin;

alter table public.training_swim_times
  drop constraint if exists training_swim_times_kind_check,
  add constraint training_swim_times_kind_check check (kind in ('training', 'test', 'competition'));

commit;
