  -- After 216. No player is opted in by this migration. The existing room
  -- budget and roster remain in force. Only the game shares this scope.
  begin;

  create or replace function public.legends_beta_pair(a uuid,b uuid) returns boolean
  language sql stable set search_path = '' as $$
    select a<>b and exists (
      select 1 from public.swim_legends_pilots
      where setting_key='swim_legends_room_ai'
        and setting_value @> '{"enabled":true,"betaAcross":true,"betaTogether":true}'::jsonb
        and case when jsonb_typeof(setting_value->'allowed')='array'
          then jsonb_array_length(setting_value->'allowed') between 2 and 12
            and (setting_value->'allowed') ?& array[a::text,b::text]
          else false end
    ) and (select count(*) from public.swim_legends_players
            where club_key in (a,b) and club_group is not null)=2
  $$;
  revoke all on function public.legends_beta_pair(uuid,uuid) from public,anon,authenticated;
  grant execute on function public.legends_beta_pair(uuid,uuid) to service_role;

  -- A room can now hold up to 66 small Simhäng pair records alongside
  -- today's conversations. The other private pilots keep their old limit.
  alter table public.swim_legends_pilots
    drop constraint if exists swim_legends_pilots_setting_value_check,
    add constraint swim_legends_pilots_setting_value_check check (
      jsonb_typeof(setting_value)='object' and setting_value ? 'revision'
      and jsonb_typeof(setting_value->'enabled')='boolean'
      and octet_length(setting_value::text)<=case when setting_key='swim_legends_room_ai' then 196608 else 8192 end
    );
  -- Up to 20 skills, with at most three training receipts each.
  alter table public.swim_legends_players
    drop constraint if exists swim_legends_players_training_state_check,
    add constraint swim_legends_players_training_state_check
      check (jsonb_typeof(training_state)='object' and octet_length(training_state::text)<65536);

  -- A successful scene and the two independent memories commit together.
  -- No transcript or name is copied. Club keys are resolved on authorised reads.
  -- The first lesson in a stroke/part wins, even after its bonus is spent.
  create or replace function public.legends_remember_tips(room jsonb, scenes jsonb)
  returns void language plpgsql set search_path = '' as $$
  declare
    tip record;
  begin
    if not (room @> '{"enabled":true}'::jsonb) then return; end if;
    for tip in
      select distinct on (learner.club_key, skill)
        learner.club_key, teacher.club_key as peer, skill, (e->>'at')::bigint as learned, e ? 'automatic' as automatic
      from jsonb_array_elements(scenes) e
      cross join generate_series(0,1) i
      cross join lateral (select e->'skills'->(1-i) as skill) s
      join public.swim_legends_players learner on learner.club_key::text=e->'pair'->>i
      join public.swim_legends_players teacher on teacher.club_key::text=e->'pair'->>(1-i)
      where e->>'status'='ready'
        and case when jsonb_typeof(e->'lines')='array' then jsonb_array_length(e->'lines')=4 else false end
        and e->>'at' ~ '^[0-9]{1,14}$'
        and (not (e ? 'automatic') or (room->>'offline'='true' and e->>'automatic'=room->>'config'
          and room->'grants'->(e->'pair'->>0)->>'until' is distinct from '0'
          and room->'grants'->(e->'pair'->>1)->>'until' is distinct from '0'))
        and learner.club_key<>teacher.club_key and learner.club_group is not null and teacher.club_group is not null
        and (room->'allowed') ?& array[learner.club_key::text,teacher.club_key::text]
        and (learner.club_group=teacher.club_group or (learner.club_friends and teacher.club_friends)
          or room->>'betaAcross'='true')
        and skill->>'stroke' in ('freestyle','breaststroke','backstroke','butterfly')
        and skill->>'part' in ('start','under','kick','timing','turn')
      order by learner.club_key, skill, learned
    loop
      update public.swim_legends_players
        set training_state=training_state || jsonb_build_object('techniqueMemory',
          coalesce(training_state->'techniqueMemory','{}'::jsonb) ||
          jsonb_build_object((tip.skill->>'stroke')||'/'||(tip.skill->>'part'),
            jsonb_build_object('at',tip.learned,'from',tip.peer,'automatic',tip.automatic,'uses','[]'::jsonb)))
          || case when training_state ? 'round' and not (training_state->'round' ? 'beforeGrant')
            then jsonb_build_object('round',training_state->'round' || jsonb_build_object('beforeGrant',training_revision))
            else '{}'::jsonb end,
          training_revision=training_revision+1
        where club_key=tip.club_key and not (coalesce(training_state->'techniqueMemory','{}'::jsonb)
          ? ((tip.skill->>'stroke')||'/'||(tip.skill->>'part')));
    end loop;
  end $$;
  revoke all on function public.legends_remember_tips(jsonb,jsonb) from public,anon,authenticated,service_role;

  create or replace function public.legends_on_technique_tip() returns trigger
  language plpgsql security definer set search_path = '' as $$
  declare
    ready jsonb;
  begin
    if tg_op='UPDATE' and old.setting_value->'events' is not distinct from new.setting_value->'events' then return null; end if;
    select jsonb_agg(e) into ready from jsonb_array_elements(new.setting_value->'events') e
      where e->>'status'='ready' and e ? 'lines'
        and not exists (select 1 from jsonb_array_elements(old.setting_value->'events') prev
          where prev->>'id'=e->>'id' and prev->>'status'='ready');
    if ready is not null then perform public.legends_remember_tips(new.setting_value,ready); end if;
    return null;
  end $$;
  revoke all on function public.legends_on_technique_tip() from public,anon,authenticated,service_role;
  drop trigger if exists legends_on_technique_tip on public.swim_legends_pilots;
  create trigger legends_on_technique_tip after insert or update of setting_value on public.swim_legends_pilots
    for each row when (new.setting_key='swim_legends_room_ai') execute function public.legends_on_technique_tip();

  -- Include the existing, still visible scene in Min dag on upgrade. Never
  -- infer a lesson from a failed, removed or expired conversation.
  with current_room as (
    select setting_value as r, (now() at time zone 'Europe/Stockholm')::date as today
      from public.swim_legends_pilots where setting_key='swim_legends_room_ai'
  )
  select public.legends_remember_tips(r,(
    select jsonb_agg(e) from (
      select e from jsonb_array_elements(r->'events') e
        where r->>'day'=today::text or (r->>'day'=(today-1)::text and e ? 'automatic')
      union all
      select e from jsonb_array_elements(r->'previous') e
        where r->>'day'=today::text and e ? 'automatic'
    ) available
  )) from current_room;

  update public.app_settings set setting_value=setting_value||'{"technique":217}'::jsonb
    where setting_key='swim_legends_social' and setting_value @> '{"version":215,"together":216}'::jsonb;
  notify pgrst,'reload schema';
  commit;
