-- Separate consent for group members to race against game PBs.
-- Existing membership and sharing with coaches never imply consent.
begin;
alter table public.swim_legends_players
  add column if not exists club_duels boolean not null default false;
notify pgrst, 'reload schema';
commit;
