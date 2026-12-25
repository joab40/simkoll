-- 8F. Separate, voluntary disclosure to coaches. Old memberships stay private.
begin;
alter table public.swim_legends_players
  add column if not exists club_practice boolean not null default false;
notify pgrst, 'reload schema';
commit;
