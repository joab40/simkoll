-- After 215. Only the explicitly selected game careers share this scope.
-- Never change a training group, an existing PB preference or a push setting.
begin;

create or replace function public.legends_beta_pair(a uuid,b uuid) returns boolean
language sql stable set search_path = '' as $$
  select a<>b and exists (
    select 1 from public.swim_legends_pilots
    where setting_key='swim_legends_room_ai'
      and setting_value @> '{"enabled":true,"betaAcross":true,"betaTogether":true}'::jsonb
      and case when jsonb_typeof(setting_value->'allowed')='array'
        then jsonb_array_length(setting_value->'allowed') between 2 and 3
          and (setting_value->'allowed') ?& array[a::text,b::text]
        else false end
  ) and (select count(*) from public.swim_legends_players
          where club_key in (a,b) and club_group is not null)=2
$$;
revoke all on function public.legends_beta_pair(uuid,uuid) from public,anon,authenticated;
grant execute on function public.legends_beta_pair(uuid,uuid) to service_role;

-- Lock both players in the same order as 203/206 and recheck the current
-- selection after waiting. Ordinary invitations retain the original checks.

create or replace function public.legends_check_challenge() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  perform club_key from public.swim_legends_players where club_key in (new.sender,new.recipient)
    order by club_key for update;
  if new.club_group='~beta' then
    perform 1 from public.swim_legends_pilots where setting_key='swim_legends_room_ai' for share;
    if not public.legends_beta_pair(new.sender,new.recipient) then
      raise sqlstate 'PT409' using message='unavailable';
    end if;
  elsif (select count(*) from public.swim_legends_players where club_key in (new.sender,new.recipient)
    and club_group=new.club_group and club_duels)<>2 then
    raise sqlstate 'PT409' using message='unavailable';
  end if;
  delete from public.swim_legends_challenges where (status<>'finished' and expires_at<=now())
    or finished_at<now()-interval '30 days';
  if exists (select 1 from public.swim_legends_challenges where sender=new.sender and recipient=new.recipient
    and status='declined') or
    (select count(*) from public.swim_legends_challenges where sender=new.sender and recipient=new.recipient
      and created_at>now()-interval '24 hours')>=3 or
    (select count(*) from public.swim_legends_challenges where sender=new.sender and created_at>now()-interval '24 hours')>=12 then
    raise sqlstate 'PT429' using message='cooldown';
  end if;
  return new;
end $$;

create or replace function public.legends_wave_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  perform club_key from public.swim_legends_players where club_key in (new.sender,new.recipient)
    order by club_key for update;
  if new.club_group='~beta' then
    perform 1 from public.swim_legends_pilots where setting_key='swim_legends_room_ai' for share;
    if not public.legends_beta_pair(new.sender,new.recipient) then
      raise sqlstate 'PT409' using message='unavailable';
    end if;
  elsif (select count(*) from public.swim_legends_players where club_key in (new.sender,new.recipient)
      and club_group=new.club_group)<>2 then
    raise sqlstate 'PT409' using message='unavailable';
  end if;
  delete from public.swim_legends_waves where expires_at<=now();
  if exists (select 1 from public.swim_legends_waves where sender=new.sender) then
    raise sqlstate 'PT429' using message='cooldown';
  end if;
  return new;
end $$;

create or replace function public.legends_update_challenges() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  attempt jsonb := old.trial_state->'active';
  finish jsonb := new.trial_state->'last';
begin
  if old.club_group is distinct from new.club_group or (old.club_duels and not new.club_duels) then
    new.duel_push := false;
    delete from public.swim_legends_challenges where (sender=old.club_key or recipient=old.club_key)
      and (old.club_group is distinct from new.club_group or club_group<>'~beta');
  elsif attempt ? 'challengeId' and not (new.trial_state ? 'active')
    and attempt->>'id'=finish->>'id' and finish->>'id'=finish#>>'{result,id}' then
    update public.swim_legends_challenges set status='finished', result=(finish#>>'{result,total}')::integer,
      finished_at=now(), seen=false
    where id=(attempt->>'challengeId')::uuid and recipient=new.club_key
      and ((club_group=new.club_group and new.club_duels)
        or (club_group='~beta' and public.legends_beta_pair(sender,recipient)))
      and status='pending' and expires_at>now() and pool=(attempt->>'pool')::integer
      and distance=(attempt#>>'{event,distance}')::integer and stroke=attempt#>>'{event,stroke}';
  end if;
  return new;
end $$;

-- Keep 215's cleanup on departure, including private pair sessions. Changing
-- the ordinary club-wide check box alone does not remove a coach-selected
-- player from the shared beta. A personal AI pause is still independent.
create or replace function public.legends_clear_social() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' then
    if new.club_group is distinct from old.club_group or new.club_group is null then
      new.club_friends=false;
    end if;
    if not new.club_friends then new.club_friend_duels=false; end if;
    if old.club_group is not distinct from new.club_group and
      not (old.club_friends and not new.club_friends) then return new; end if;
  end if;
  update public.swim_legends_pilots
    set setting_value=jsonb_build_object('enabled',false,'config',gen_random_uuid(),'revision',gen_random_uuid()),updated_at=now()
    where setting_key='swim_legends_hangout' and setting_value->'pair' ? old.club_key::text
      and (tg_op='DELETE' or new.club_group is distinct from old.club_group
        or setting_value->'groups'->>0 is distinct from setting_value->'groups'->>1);
  -- Stop matching immediately. Keep billing counters through the day even
  -- when a participant leaves. Old reservation callbacks cannot reopen a room.
  update public.swim_legends_pilots
    set setting_value=(setting_value-'games') || jsonb_build_object('revision',gen_random_uuid(),'config',gen_random_uuid(),
      'enabled',setting_value->'enabled'='true'::jsonb and jsonb_array_length(setting_value->'allowed')>2,
      'present','{}'::jsonb,'allowed',(setting_value->'allowed')-old.club_key::text,
      'events',coalesce((select jsonb_agg(case when e->'pair' ? old.club_key::text then e-'lines'-'skills'-'topic'-'starts' else e end)
        from jsonb_array_elements(setting_value->'events') e),'[]'::jsonb)),updated_at=now()
    where setting_key='swim_legends_room_ai' and setting_value->'allowed' ? old.club_key::text
      and (tg_op='DELETE' or new.club_group is distinct from old.club_group
        or not (setting_value @> '{"enabled":true,"betaAcross":true,"betaTogether":true}'::jsonb));
  if tg_op='DELETE' then
    update public.swim_legends_pilots
      set setting_value=(setting_value-'memory')||jsonb_build_object('revision',gen_random_uuid()),updated_at=now()
      where setting_key='swim_legends_chat_pilot' and setting_value->>'profileId'=old.profile_id::text;
    return old;
  end if;
  return new;
end $$;

-- Do not revive old invitations on re-enrolment or leave a pending
-- invitation blocking a regular duel after the beta has ended.
create or replace function public.legends_trim_beta_pairs() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op='DELETE' then
    delete from public.swim_legends_challenges where club_group='~beta';
    delete from public.swim_legends_waves where club_group='~beta';
  elsif old.setting_value->'allowed' is distinct from new.setting_value->'allowed'
     or old.setting_value->'enabled' is distinct from new.setting_value->'enabled'
     or old.setting_value->'betaTogether' is distinct from new.setting_value->'betaTogether'
     or old.setting_value->'betaAcross' is distinct from new.setting_value->'betaAcross' then
    delete from public.swim_legends_challenges where club_group='~beta'
      and not public.legends_beta_pair(sender,recipient);
    delete from public.swim_legends_waves where club_group='~beta'
      and not public.legends_beta_pair(sender,recipient);
  end if;
  return null;
end $$;
revoke all on function public.legends_trim_beta_pairs() from public,anon,authenticated;
drop trigger if exists legends_trim_beta_pairs on public.swim_legends_pilots;
create trigger legends_trim_beta_pairs after update of setting_value or delete on public.swim_legends_pilots
  for each row when (old.setting_key='swim_legends_room_ai') execute function public.legends_trim_beta_pairs();

update public.app_settings set setting_value=setting_value||'{"together":216}'::jsonb
  where setting_key='swim_legends_social' and setting_value->>'version'='215';
notify pgrst,'reload schema';
commit;
