-- One record book per club installation, shared across training groups.
-- Only overrides are stored. Use the existing immutable studio revisions
-- and publish trigger, with more room for names and cumulative splits.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check
    check (kind in ('technique','shop','tour','goals','energy','records')),
  drop constraint if exists swim_legends_studio_payload_check,
  add constraint swim_legends_studio_payload_check
    check (jsonb_typeof(payload)='object' and
      octet_length(payload::text) < case when kind='records' then 262144 else 16384 end);
notify pgrst, 'reload schema';
commit;
