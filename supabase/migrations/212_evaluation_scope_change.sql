-- After 211. Replace the function used by the existing app_settings trigger.
-- Installation itself makes no changes to settings, invitations or reports.
begin;

create or replace function public.simkoll_evaluation_scope_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Stockholm')::date;
begin
  if old.setting_value is distinct from new.setting_value then
    if exists(select from public.evaluation_rounds where closed_on is null and until_date >= today) then
      raise exception 'close evaluation first' using errcode='P0001';
    end if;
    -- Invalidate only live test cards. The archive's normal housekeeping
    -- handles expired cards. An unfiltered DELETE can block the whole save.
    delete from public.evaluation_tests where until_date >= today;
  end if;
  return new;
end $$;

revoke all on function public.simkoll_evaluation_scope_change() from public,anon,authenticated,service_role;
commit;
