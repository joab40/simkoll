-- After 191. Existing careers keep credit for sessions logged before the
-- change. New careers use the shared budget from their first session.
-- Re-running the migration must never move the cutover or reset a PB.
begin;
alter table public.swim_legends_players
  add column if not exists balance_cutover timestamptz default now(),
  add column if not exists trial_state jsonb not null default '{}'::jsonb
    check (jsonb_typeof(trial_state) = 'object' and octet_length(trial_state::text) < 262144),
  add column if not exists trial_revision integer not null default 0 check (trial_revision >= 0);
alter table public.swim_legends_players alter column balance_cutover drop default;
-- Same private RLS row, same reset and profile deletion as the avatar.
notify pgrst, 'reload schema';
commit;
