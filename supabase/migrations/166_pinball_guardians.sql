begin;
-- Flipper stores hundreds of points. All other games keep their existing limit.
alter table public.game_scores drop constraint if exists game_scores_score_check;
alter table public.game_scores add constraint game_scores_score_check
  check (score >= 0 and score <= case when game_key = 'norrland' then 10000000 else 100000 end);
insert into public.artifact_catalog (artifact_key, name, emoji, description)
values ('norrland_ragnarok', 'Ragnaröks besegrare', '🐉', 'Besegrade alla fyra bossarna i en och samma omgång av Norrlandsmästerskapen.')
on conflict (artifact_key) do nothing;
commit;
