-- After 190. Keep every existing discipline and add 4 x 200 free in both pools.
alter table public.swim_legends_relay_goals
  drop constraint if exists swim_legends_relay_goals_discipline_check,
  add constraint swim_legends_relay_goals_discipline_check check (
    discipline ~ '^(km-(25-(25|50|100)|50-(50|100))|(week|sim)-25-25)-(medley|freestyle)$'
    or discipline in ('km-25-200-freestyle', 'km-50-200-freestyle')
  );
