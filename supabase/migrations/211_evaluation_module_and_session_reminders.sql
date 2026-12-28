-- Requires 208–210. No survey is opened, no invitations or pushes are sent.
begin;

insert into public.app_settings(setting_key,setting_value)
values ('module_evaluation','{"scope":"off","groupIds":[]}'::jsonb)
on conflict (setting_key) do nothing;

alter table public.evaluation_comments add column if not exists author_name text;

-- A module change cannot silently restart a collection, revoke an invitation
-- mid-answer or discard a report. Close the round explicitly first.
create or replace function public.simkoll_evaluation_scope_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.setting_value is distinct from new.setting_value then
    if exists(select from public.evaluation_rounds where closed_on is null
        and until_date >= (now() at time zone 'Europe/Stockholm')::date) then
      raise exception 'close evaluation first' using errcode='P0001';
    end if;
    delete from public.evaluation_tests;
  end if;
  return new;
end $$;
revoke all on function public.simkoll_evaluation_scope_change() from public,anon,authenticated,service_role;
drop trigger if exists evaluation_scope_change on public.app_settings;
create trigger evaluation_scope_change before update of setting_value on public.app_settings
  for each row when (new.setting_key='module_evaluation')
  execute function public.simkoll_evaluation_scope_change();

-- The 208 counters and 209 round snapshots remain the source of truth.
-- All new collection is by invitation, never by a manually supplied identity.
create or replace function public.simkoll_evaluation_app(
  p_action text, p_token text default null, p_coach uuid default null, p_ver int default null,
  p_id uuid default null, p_payload jsonb default '{}', p_sign boolean default false, p_session text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Stockholm')::date;
  config jsonb; allowed jsonb; whole_club boolean; enabled boolean;
  result jsonb; people jsonb; ids jsonb; who uuid; kind text; signature text;
  test_info jsonb;
begin
  select setting_value into config from public.app_settings where setting_key='module_evaluation' for share;
  whole_club:=coalesce(config->>'scope'='all',false);
  allowed:=case when config->>'scope'='groups' and jsonb_typeof(config->'groupIds')='array'
    then config->'groupIds' else '[]'::jsonb end;
  enabled:=whole_club or jsonb_array_length(allowed)>0;

  if p_action='invitation' then
    if not enabled then return '{}'::jsonb; end if;
    if p_coach is null then
      select p.id into who from public.profile_sessions s join public.profiles p on p.id=s.profile_id
        where s.token_hash=p_token and s.expires_at>now() and p.active and p.approval_status='approved'
          and (whole_club or allowed ? p.training_group);
      if who is null then return '{}'::jsonb; end if;
      select jsonb_build_object('id',t.id,'test',true,'role','swimmer','version',1,
          'until',t.until_date,'title',t.title,'questions',t.questions) into test_info
        from public.evaluation_tests t join public.coach_accounts c on c.id=t.sender
        where t.profile_id=who and t.until_date>=today and c.status='active' and c.role='superadmin';
      if found then return jsonb_build_object('invitation',test_info); end if;
    end if;
    result:=public.simkoll_evaluation_delivery('invitation',p_token,p_coach,p_ver);
    return result-'paper';
  elsif p_action='submit' then
    if not enabled then raise exception 'closed' using errcode='P0001'; end if;
    -- The bearer is checked in 208. Recheck group membership when scoped,
    -- and require an independently authenticated owner for signed comments.
    -- No identity or signature is ever written to the vote counters.
    if not whole_club or p_sign then
      select a.audience,a.actor_id into kind,who
        from public.evaluation_rounds r join public.evaluation_recipients a on a.round_id=r.id
        left join public.profiles p on a.audience='swimmer' and p.id=a.actor_id
        where r.id=p_id and r.closed_on is null and r.until_date>=today
          and (a.audience='coach' or (p.active and p.approval_status='approved'
            and (whole_club or allowed ? p.training_group)))
          and encode(sha256(convert_to(public.simkoll_evaluation_ticket(r.invitation_key,a.audience,a.actor_id),'UTF8')),'hex')=p_token;
      if not found then raise exception 'no invitation' using errcode='42501'; end if;
    end if;
    if p_sign then
      if kind='swimmer' then
        select p.display_name into signature from public.profiles p join public.profile_sessions s on s.profile_id=p.id
          where p.id=who and s.token_hash=p_session and s.expires_at>now();
      else
        select display_name into signature from public.coach_accounts where id=who and id=p_coach
          and status='active' and session_version=p_ver and role in ('coach','head_coach','superadmin');
      end if;
      if nullif(trim(signature),'') is null then raise exception 'missing signature' using errcode='42501'; end if;
      if not (p_payload ?| array['21','22','23']) or (p_payload->>'1'='0' and p_payload ? '21') then
        raise exception 'invalid comment' using errcode='22023';
      end if;
      result:=public.simkoll_evaluation('submit',p_token,null,null,p_id,p_payload-array['21','22','23']);
      if not (result ? 'already') then
        insert into public.evaluation_comments(round_id,audience,question,body,author_name)
          select p_id,kind,key::integer,trim(value),signature from jsonb_each_text(p_payload)
            where key in ('21','22','23');
      end if;
      return result;
    end if;
    return public.simkoll_evaluation('submit',p_token,null,null,p_id,p_payload);
  end if;

  if not exists(select from public.coach_accounts where id=p_coach and session_version=p_ver
      and status='active' and role='superadmin') then raise exception 'forbidden' using errcode='42501'; end if;
  if p_action='manage' then
    result:=public.simkoll_evaluation_delivery('manage',null,p_coach,p_ver);
    select jsonb_agg(jsonb_build_object('id',t.id,'name',p.display_name,'until',t.until_date) order by p.display_name,t.id)
      into test_info from public.evaluation_tests t join public.profiles p on p.id=t.profile_id where t.until_date>=today;
    return result||jsonb_build_object('moduleReady',true,'tests',coalesce(test_info,'[]'::jsonb));
  elsif p_action='comments' then
    -- Enforce the closed-round check and lock before reading any comments.
    perform public.simkoll_evaluation('comments',null,p_coach,p_ver,p_id);
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('role',c.audience,'question',c.question,
      'text',c.body,'author',c.author_name)) order by c.id) into result from public.evaluation_comments c
      where c.round_id=p_id and c.audience in (
        select audience from public.evaluation_counts where round_id=p_id and question=1
          group by audience having sum(votes)>=case audience when 'coach' then 3 else 5 end);
    return jsonb_build_object('comments',coalesce(result,'[]'::jsonb));
  elsif p_action in ('close','report','purge','notes') then
    return public.simkoll_evaluation(p_action,null,p_coach,p_ver,p_id,p_payload);
  elsif p_action in ('delete','save-template') then
    return public.simkoll_evaluation_delivery(p_action,null,p_coach,p_ver,p_id,p_payload);
  elsif p_action='stop-test' then
    -- Match the unique test IDs, not profile IDs from a potentially stale screen.
    ids:=p_payload->'ids';
    if p_payload->'confirm' is distinct from 'true'::jsonb or jsonb_typeof(ids) is distinct from 'array'
      or jsonb_array_length(ids)=0 then raise exception 'confirmation' using errcode='22023'; end if;
    delete from public.evaluation_tests where ids ? id::text;
    if not found then raise exception 'stale test' using errcode='P0001'; end if;
    return jsonb_build_object('deleted',true);
  end if;

  if not enabled then raise exception 'disabled' using errcode='42501'; end if;
  if p_action='recipients' then
    result:=public.simkoll_evaluation_delivery('recipients',null,p_coach,p_ver,p_id);
    select jsonb_agg(item order by nr) into people from jsonb_array_elements(result->'people') with ordinality as x(item,nr)
      where whole_club or item->>'role'='coach' or allowed ? (item->>'groupId');
    return jsonb_build_object('people',coalesce(people,'[]'::jsonb));
  end if;
  if p_action not in ('send-test','open-selected') or p_payload->'confirm' is distinct from 'true'::jsonb then
    raise exception 'action' using errcode='22023';
  end if;
  -- Test cards and live invitations can never replace one another.
  lock table public.evaluation_tests in share row exclusive mode;
  if exists(select from public.evaluation_tests where until_date>=today)
    or exists(select from public.evaluation_rounds where closed_on is null and until_date>=today) then
    raise exception 'already running' using errcode='P0001';
  end if;
  if p_action='send-test' then
    ids:=p_payload->'ids';
    if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids) not between 1 and 3
      or jsonb_array_length(ids)<>(select count(*) from public.simkoll_evaluation_people(p_coach) a
        where a.kind in ('test','swimmer') and (whole_club or allowed ? a.team) and ids ? a.actor::text)
      then raise exception 'test recipients' using errcode='22023'; end if;
    perform public.simkoll_evaluation_delivery('save-template',null,p_coach,p_ver,null,p_payload);
    insert into public.evaluation_tests(profile_id,sender,title,questions,until_date)
      select value::uuid,p_coach,trim(p_payload->>'title'),p_payload->'forms'->'swimmer',today+6
        from jsonb_array_elements_text(ids)
      on conflict(profile_id) do update set id=excluded.id,sender=excluded.sender,title=excluded.title,
        questions=excluded.questions,until_date=excluded.until_date;
    return jsonb_build_object('count',jsonb_array_length(ids),'until',today+6);
  end if;
  ids:=p_payload->'targets'->'swimmer';
  if not whole_club and jsonb_array_length(ids)<>(select count(*) from public.simkoll_evaluation_people(p_coach) a
    where a.kind='swimmer' and allowed ? a.team and ids ? a.actor::text)
    then raise exception 'group' using errcode='22023'; end if;
  return public.simkoll_evaluation_delivery('open-selected',null,p_coach,p_ver,p_id,p_payload);
end $$;

revoke all on function public.simkoll_evaluation_app(text,text,uuid,integer,uuid,jsonb,boolean,text)
  from public,anon,authenticated;
grant execute on function public.simkoll_evaluation_app(text,text,uuid,integer,uuid,jsonb,boolean,text) to service_role;
-- Old collection entry points remain available only to the owner's functions.
revoke execute on function public.simkoll_evaluation(text,text,uuid,integer,uuid,jsonb),
  public.simkoll_evaluation_delivery(text,text,uuid,integer,uuid,jsonb) from service_role;

-- Keep the evening check-in reminder at day level. Each club session can
-- independently claim its own feedback reminder, including on concurrent runs.
alter table public.training_reminder_deliveries add column if not exists session_slot text not null default 'day';
alter table public.training_reminder_deliveries drop constraint if exists training_reminder_deliveries_pkey;
alter table public.training_reminder_deliveries add primary key(profile_id,reminder_date,session_slot);
alter table public.training_reminder_deliveries drop constraint if exists training_reminder_slot_check;
alter table public.training_reminder_deliveries add constraint training_reminder_slot_check check (
  session_slot='day' or (reminder_kind='afterTraining' and session_slot in ('strength','morning_swim','afternoon_swim'))
);

-- Return routing data only. Re-read linked plans to reflect moves and
-- cancellations. Raw calendar check-ins have a server-verified snapshot instead.
create or replace function public.simkoll_due_training_feedback(p_now timestamptz default now())
returns table(profile_id uuid,reminder_date date,session_slot text)
language sql stable security definer set search_path = '' as $$
  with checkins as (
    select distinct on (b.profile_id,b.activity_date,b.session_slot)
      b.profile_id,b.activity_date,b.session_slot,b.workout_reference,b.scheduled_session,
      b.created_at,p.training_group,coalesce(b.activity_type,'swim') as sport
    from public.responses b join public.profiles p on p.id=b.profile_id
    where p.active and p.approval_status='approved' and p.is_test_profile=false
      and b.activity_date between (p_now at time zone 'Europe/Stockholm')::date-1
        and (p_now at time zone 'Europe/Stockholm')::date
      and b.day_type='before' and b.competition is not true and b.created_at<=p_now
      and ((b.session_slot='strength' and b.activity_type='strength' and b.workout_reference is not null)
        or (b.session_slot in ('morning_swim','afternoon_swim') and coalesce(b.activity_type,'swim')='swim'))
    order by b.profile_id,b.activity_date,b.session_slot,b.created_at desc,b.id desc
  ), candidates as (
    select b.*,s.clock_time,s.minutes
    from checkins b cross join lateral (
      select b.scheduled_session->>'time' as clock_time,
        case when b.scheduled_session->>'durationMinutes' ~ '^[0-9]{1,4}$'
          then (b.scheduled_session->>'durationMinutes')::int end as minutes
        where b.workout_reference like 'calendar:%'
      union all
      select t.calendar_link->>'time',case
          when t.calendar_link->>'durationMinutes' ~ '^[0-9]{1,4}$' then (t.calendar_link->>'durationMinutes')::int
          when not (t.calendar_link ? 'durationMinutes') then coalesce(t.duration_minutes,w.duration_minutes)
        end
        from public.training_plans t left join public.daily_workouts w
          on w.id=t.source_workout_id and w.workout_date=t.plan_date
        where t.plan_date=b.activity_date and t.activity_type=b.sport and not t.hidden_from_weekly_planning
          and (coalesce(cardinality(t.target_groups),0)=0 or b.training_group=any(t.target_groups))
          and t.calendar_link->>'mode'='linked' and t.calendar_link->>'detachedWorkoutId' is null
          and (b.workout_reference='plan:'||t.id::text or b.workout_reference='workout:'||w.id::text
            or (b.workout_reference is null and b.sport='swim'))
          and (b.sport='strength' or b.session_slot=coalesce(nullif(t.time_of_day,''),
            case when t.calendar_link->>'time'<'12:00' then 'morning' else 'afternoon' end)||'_swim')
    ) s
  ), times as (
    select c.*,case when c.clock_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and c.clock_time<>'00:00' and c.minutes between 1 and 1440
      then ((c.activity_date+c.clock_time::time) at time zone 'Europe/Stockholm')
        + make_interval(mins=>c.minutes+30) end as due
    from candidates c
  ), pending as (
    -- No arbitrary choice between different session ends for swim alternatives.
    select x.profile_id,x.activity_date,x.session_slot,x.created_at
    from times x group by x.profile_id,x.activity_date,x.session_slot,x.created_at
    having count(x.due)=count(*) and min(x.due)=max(x.due)
      and max(x.due)<=p_now and max(x.due)>p_now-interval '1 hour'
  )
  select x.profile_id,x.activity_date,x.session_slot from pending x
    where not exists(select from public.responses r where r.profile_id=x.profile_id and r.activity_date=x.activity_date
      and ((r.day_type='after' and r.competition is not true and r.session_slot=x.session_slot)
        or (r.day_type in ('rest','sick') and r.created_at>=x.created_at)))
    -- The existing completion event also covers feedback submitted anonymously.
    and not exists(select from public.point_events e where e.profile_id=x.profile_id
      and e.event_type='training_feedback' and e.source_key=x.activity_date::text||':'||x.session_slot)
    and not exists(select from public.training_reminder_deliveries d where d.profile_id=x.profile_id
      and d.reminder_date=x.activity_date and (d.session_slot=x.session_slot
        or (d.session_slot='day' and d.reminder_kind='afterTraining' and x.session_slot<>'strength')))
$$;
revoke all on function public.simkoll_due_training_feedback(timestamptz) from public,anon,authenticated;
grant execute on function public.simkoll_due_training_feedback(timestamptz) to service_role;

notify pgrst,'reload schema';
commit;
