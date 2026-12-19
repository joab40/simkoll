-- One optional club record per swimmer. No change to public profile payloads.
begin;
create table if not exists public.swimmer_competition_licenses (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  license_code text not null unique check (
    license_code ~ '^[A-Z0-9]{3,16}$' and license_code ~ '[0-9]'
    and length(regexp_replace(license_code, '[^0-9]', '', 'g')) < 10
  ),
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.swimmer_competition_licenses enable row level security;
revoke all on public.swimmer_competition_licenses from public, anon, authenticated;
grant select, insert, update, delete on public.swimmer_competition_licenses to service_role;

-- Serialize writes with profile archival, including a concurrent first insert.
create or replace function public.check_competition_license_profile()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform 1 from public.profiles
    where id = new.profile_id and active and approval_status = 'approved'
    for share;
  if not found then
    raise exception 'Profile unavailable' using errcode = '23503';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.check_competition_license_profile() from public, anon, authenticated;
drop trigger if exists check_license_profile on public.swimmer_competition_licenses;
create trigger check_license_profile before insert or update on public.swimmer_competition_licenses
  for each row execute function public.check_competition_license_profile();

-- Temporary suspension (pending) preserves the record. Archival removes it.
create or replace function public.clear_archived_competition_license()
returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.swimmer_competition_licenses where profile_id = new.id;
  return new;
end;
$$;
revoke all on function public.clear_archived_competition_license() from public, anon, authenticated;
drop trigger if exists clear_archived_license on public.profiles;
create trigger clear_archived_license after update of active, approval_status on public.profiles
  for each row when (not new.active or new.approval_status = 'rejected')
  execute function public.clear_archived_competition_license();
commit;
