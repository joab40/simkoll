-- Apply after 186. The same private row and RLS policy cover all game progress.
-- Training writes use an independent revision so avatar edits cannot overwrite them.
alter table public.swim_legends_players
  add column if not exists training_since date not null default date_trunc('week', now() at time zone 'Europe/Stockholm')::date,
  add column if not exists training_revision integer not null default 0 check (training_revision >= 0),
  add column if not exists training_state jsonb not null default '{}'::jsonb
    check (jsonb_typeof(training_state) = 'object' and octet_length(training_state::text) < 32768);
