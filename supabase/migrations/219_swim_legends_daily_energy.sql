-- Publish one dated daily-rate change. SQL 196 still prices all earlier
-- unpaid dates using their own published rules or the historical default.
begin;
lock table public.swim_legends_studio in share row exclusive mode;
do $$
declare
  latest public.swim_legends_studio%rowtype;
  live jsonb;
  next_revision integer;
begin
  if exists (select 1 from public.swim_legends_studio
             where kind = 'energy' and coach_id = 'migration-219') then
    return;
  end if;
  select * into latest from public.swim_legends_studio
    where kind = 'energy' order by revision desc limit 1;
  select payload into live from public.swim_legends_studio
    where kind = 'energy' and published order by revision desc limit 1;
  next_revision := coalesce(latest.revision, 0) + 1;
  live := coalesce(live, '{"welcome":50,"planning":10,"diary":5,"reflection":5,"quiz":5,"recovery":5}'::jsonb);
  -- The existing publication trigger also updates app_settings.
  insert into public.swim_legends_studio(kind, revision, published, coach_id, author, payload)
    values ('energy', next_revision, true, 'migration-219', 'Swim Legends · dagsenergi',
            live || '{"daily":100}'::jsonb);
  -- Carry pending changes forward without publishing any draft fields.
  if latest.published is false then
    insert into public.swim_legends_studio(kind, revision, published, coach_id, author, payload)
      values ('energy', next_revision + 1, false, 'migration-219', 'Swim Legends · sparat utkast',
              latest.payload || '{"daily":100}'::jsonb);
  end if;
end $$;
commit;
