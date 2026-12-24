-- After 193. Extend the existing append-only coach editor to the tour.
-- The publish trigger writes swim_legends_tour only for published revisions.
-- Private entries, awards and compact replays stay with the player's trial_state.
begin;
alter table public.swim_legends_studio
  drop constraint if exists swim_legends_studio_kind_check,
  add constraint swim_legends_studio_kind_check check (kind in ('technique','shop','tour'));
-- Store one replaceable game screen, never a browsing history. The same
-- server-only profile row is deleted when the swimmer resets the game.
alter table if exists public.swim_legends_players
  add column if not exists club_activity jsonb,
  add column if not exists club_live boolean not null default false,
  add column if not exists club_test_pb boolean not null default false;
notify pgrst, 'reload schema';
commit;
