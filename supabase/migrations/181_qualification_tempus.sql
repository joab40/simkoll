-- Apply after 180. Only the server reads the two fields used for class selection.
begin;
create table if not exists public.qualification_tempus (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  tempus_id text not null check (tempus_id ~ '^[0-9]{1,12}$'),
  birth_year integer not null check (birth_year between 1900 and 2100),
  division text not null check (division in ('F','M'))
);
alter table public.qualification_tempus enable row level security;
revoke all on public.qualification_tempus from public, anon, authenticated;
grant select,insert,update,delete on public.qualification_tempus to service_role;

-- No row = automatic. An explicit empty selection must stay empty across syncs.
alter table public.qualification_classes alter column category drop not null;
alter table public.qualification_classes drop constraint if exists qualification_visible_class;
alter table public.qualification_classes add constraint qualification_visible_class check (not visible or category is not null);

create or replace function public.clear_qualification_tempus_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.qualification_tempus where profile_id = new.id;
  update public.qualification_classes set visible=false where profile_id=new.id and visible;
  return new;
end;
$$;
revoke all on function public.clear_qualification_tempus_link() from public,anon,authenticated;
drop trigger if exists clear_qualification_tempus_link on public.profiles;
create trigger clear_qualification_tempus_link after update of tempus_id on public.profiles
  for each row when (old.tempus_id is distinct from new.tempus_id)
  execute function public.clear_qualification_tempus_link();
commit;
