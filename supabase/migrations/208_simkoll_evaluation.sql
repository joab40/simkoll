-- Simkoll pilot evaluation v1. Installing or re-running this migration never
-- creates or opens a survey. No ballots, timestamps on answers or profile joins.
begin;
create table if not exists public.evaluation_rounds (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  version int not null default 1,
  period_start date not null, period_end date not null,
  opened_on date not null, until_date date not null, closed_on date,
  swimmers integer not null default 0, coaches integer not null default 0,
  usage_summary jsonb,
  notes jsonb not null default '{}', revision integer not null default 0,
  comments_removed boolean not null default false,
  check (period_start<=period_end and period_end<=opened_on and period_end<=until_date and until_date>=opened_on)
);
create table if not exists public.evaluation_participants (
  round_id uuid not null references public.evaluation_rounds,
  audience text not null check (audience in ('swimmer','coach')),
  ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$'),
  submitted boolean not null default false
);
create table if not exists public.evaluation_counts (
  round_id uuid not null references public.evaluation_rounds,
  audience text not null check (audience in ('swimmer','coach')),
  question int not null check (question between 1 and 20),
  choice int not null check (choice between -1 and 10),
  votes integer not null check(votes>0),
  primary key(round_id,audience,question,choice)
);
create table if not exists public.evaluation_comments (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.evaluation_rounds,
  audience text not null check (audience in ('swimmer','coach')),
  question int not null check (question in (21,22,23)),
  body text not null check (char_length(body) between 1 and 400)
);
alter table public.evaluation_rounds enable row level security;
alter table public.evaluation_participants enable row level security;
alter table public.evaluation_counts enable row level security;
alter table public.evaluation_comments enable row level security;
revoke all on public.evaluation_rounds, public.evaluation_participants, public.evaluation_counts,
  public.evaluation_comments from public, anon, authenticated, service_role;

create or replace function public.simkoll_evaluation(
  p_action text, p_token text default null, p_coach uuid default null, p_ver int default null,
  p_id uuid default null, p_payload jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (clock_timestamp() at time zone 'Europe/Stockholm')::date;
  kind text;
  r public.evaluation_rounds%rowtype;
  entry record; q int; last_choice int; answer text;
  data jsonb; result jsonb; choices jsonb; n int;
begin
  if p_action='status' then
    return jsonb_build_object('open',exists(select from public.evaluation_rounds
      where closed_on is null and until_date>=today));
  elsif p_action='redeem' then
    select jsonb_build_object('id',s.id,'role',p.audience,'version',s.version,'until',s.until_date,
      'from',s.period_start,'to',s.period_end) into data
    from public.evaluation_rounds s join public.evaluation_participants p on p.round_id=s.id
    where p.ticket_hash=p_token and not p.submitted and s.closed_on is null and s.until_date>=today;
    if not found then raise exception 'invalid ticket' using errcode='42501'; end if;
    return jsonb_build_object('invitation',data);
  elsif p_action is distinct from 'submit' then
    if not exists(select from public.coach_accounts c where c.id=p_coach and c.status='active'
      and c.session_version=p_ver and c.role='superadmin') then
      raise exception 'forbidden' using errcode='42501';
    end if;
  end if;

  if p_action='manage' then
    select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name)
      into data from public.training_groups where active;
    select jsonb_agg(jsonb_build_object('id',s.id,'version',s.version,'from',s.period_start,'to',s.period_end,
      'opened',s.opened_on,'until',s.until_date,'closed',coalesce(s.closed_on,case when s.until_date<today then s.until_date end),
      'swimmer',jsonb_build_object('total',s.swimmers,'received',coalesce(n.sw,0)),
      'coach',jsonb_build_object('total',s.coaches,'received',coalesce(n.co,0))) order by s.seq desc)
      into result from public.evaluation_rounds s left join (
        select round_id,sum(votes) filter(where audience='swimmer') sw,sum(votes) filter(where audience='coach') co
        from public.evaluation_counts where question=1 group by round_id
      ) n on n.round_id=s.id;
    return jsonb_build_object('today',today,'groups',coalesce(data,'[]'::jsonb),'rounds',coalesce(result,'[]'::jsonb));
  elsif p_action='open' then
    -- Serialise opens even before the first row exists. A stale page can't launch a new campaign.
    lock table public.evaluation_rounds in share row exclusive mode;
    select * into r from public.evaluation_rounds order by seq desc limit 1;
    if r.id is distinct from p_id or (r.closed_on is null and r.until_date>=today) then
      raise exception 'conflict' using errcode='P0001';
    end if;
    if (p_payload->>'until')::date>today+90 then raise exception 'dates' using errcode='22023'; end if;
    if jsonb_typeof(p_payload->'groups') is distinct from 'array' or exists(
      select from jsonb_array_elements_text(p_payload->'groups') g
        where not exists(select from public.training_groups t where t.id=g.value and t.active)
    ) then raise exception 'invalid group' using errcode='22023'; end if;
    foreach kind in array array['swimmer','coach'] loop
      choices := p_payload->'tickets'->kind;
      if jsonb_typeof(choices) is distinct from 'array' or jsonb_array_length(choices)>300
        or jsonb_array_length(choices)<(case kind when 'coach' then 3 else 5 end) then
        raise exception 'invalid tickets' using errcode='22023';
      end if;
    end loop;
    insert into public.evaluation_rounds(period_start,period_end,opened_on,until_date,swimmers,coaches)
      values ((p_payload->>'from')::date,(p_payload->>'to')::date,today,(p_payload->>'until')::date,
        jsonb_array_length(p_payload->'tickets'->'swimmer'),jsonb_array_length(p_payload->'tickets'->'coach'))
      returning * into r;
    delete from public.evaluation_participants where round_id<>r.id;
    insert into public.evaluation_participants(round_id,audience,ticket_hash)
      select r.id,t.key,s.value from jsonb_each(p_payload->'tickets') t
        cross join lateral jsonb_array_elements_text(t.value) s;

    -- One independent snapshot, never joined to a ticket or a vote. Include
    -- non-respondents. No individual or per-group breakdown is retained.
    if jsonb_array_length(p_payload->'groups')>0 then
      with cohort as (
        select p.id from public.profiles p where p.active and p.approval_status='approved'
          and not p.is_test_profile and (p_payload->'groups') ? p.training_group
          and not exists(select from public.coach_accounts c where c.linked_profile_id=p.id)
      ), activity as (
        select a.profile_id,a.activity_date from public.profile_daily_activity a join cohort c on c.id=a.profile_id
          where a.activity_date between r.period_start and r.period_end
      ), feedback as (
        select f.profile_id from public.responses f join cohort c on c.id=f.profile_id
          where f.activity_date between r.period_start and r.period_end and f.day_type='after' and not coalesce(f.competition,false)
      )
      select jsonb_build_object(
        'groups',jsonb_array_length(p_payload->'groups'),'profiles',count(*),
        'active',(select count(distinct profile_id) from activity),
        'first',case when r.period_end-r.period_start>=27 then
          (select count(distinct profile_id) from activity where activity_date<r.period_start+14) end,
        'last',case when r.period_end-r.period_start>=27 then
          (select count(distinct profile_id) from activity where activity_date>r.period_end-14) end,
        'reports',(select count(*) from feedback),
        'reporters',(select count(distinct profile_id) from feedback),
        'planners',(select count(distinct s.profile_id) from public.planned_training_sessions s
          join cohort c on c.id=s.profile_id where s.planned_date between r.period_start and r.period_end)
      ) into data from cohort having count(*)>=5;
      update public.evaluation_rounds set usage_summary=data where id=r.id;
    end if;
    return jsonb_build_object('id',r.id);
  end if;

  -- Close and submit share a lock. A retry or a second tab cannot increment a counter twice.
  select * into r from public.evaluation_rounds where id=p_id for update;
  if not found then raise exception 'unknown round' using errcode='P0002'; end if;
  today := (clock_timestamp() at time zone 'Europe/Stockholm')::date;
  if p_action='submit' then
    if r.closed_on is not null or r.until_date<today then raise exception 'closed' using errcode='P0001'; end if;
    if jsonb_typeof(p_payload) is distinct from 'object' or not (p_payload ?& array['1','19']) then
      raise exception 'answers' using errcode='22023';
    end if;
    update public.evaluation_participants set submitted=true
      where round_id=p_id and ticket_hash=p_token and not submitted returning audience into kind;
    if not found then
      if exists(select from public.evaluation_participants where round_id=p_id and ticket_hash=p_token and submitted)
        then return jsonb_build_object('submitted',true,'already',true); end if;
      raise exception 'forbidden' using errcode='42501';
    end if;
    for entry in select * from jsonb_each(p_payload) loop
      if entry.key !~ '^([1-9]|1[0-9]|2[0-3])$' then raise exception 'unknown question' using errcode='22023'; end if;
      q := entry.key::int;
      if p_payload->>'1'='0' and q not in (1,3,19,22,23) then raise exception 'branch' using errcode='22023'; end if;
      if q in (21,22,23) then
        answer := trim(p_payload->>entry.key);
        if jsonb_typeof(entry.value)<>'string' or char_length(answer) not between 1 and 400 then
          raise exception 'invalid comment' using errcode='22023';
        end if;
        insert into public.evaluation_comments(round_id,audience,question,body) values(p_id,kind,q,answer);
      else
        if q in (2,3,20) then
          choices := entry.value;
          n := jsonb_array_length(choices);
          if n not between 1 and (case when q=20 then 3 else 11 end)
            or n<>(select count(distinct value) from jsonb_array_elements(choices))
            or (n>1 and choices @> '[10]'::jsonb) then
            raise exception 'invalid selection' using errcode='22023';
          end if;
          last_choice := 10;
        else
          choices := jsonb_build_array(entry.value);
          last_choice := case q when 1 then 6 when 19 then 4 else 5 end;
        end if;
        if exists(select from jsonb_array_elements(choices) v
          where jsonb_typeof(v.value)<>'number' or v.value::text !~ '^(0|[1-9]|10)$' or v.value::int>last_choice) then
          raise exception 'invalid option' using errcode='22023';
        end if;
        -- A separate base counts respondents, not ticks, on multi-select items.
        if q in (2,3,20) then choices := choices || '[-1]'::jsonb; end if;
        insert into public.evaluation_counts as c(round_id,audience,question,choice,votes)
          select p_id,kind,q,v.value::int,1 from jsonb_array_elements_text(choices) v
          on conflict(round_id,audience,question,choice) do update set votes=c.votes+1;
      end if;
    end loop;
    return jsonb_build_object('submitted',true);
  elsif p_action='close' then
    update public.evaluation_rounds set closed_on=coalesce(closed_on,least(today,until_date)) where id=p_id;
    delete from public.evaluation_participants where round_id=p_id;
    return jsonb_build_object('id',p_id);
  end if;
  if r.closed_on is null and r.until_date>=today then raise exception 'still open' using errcode='P0001'; end if;
  if p_action='report' then
    -- No live results, subgroup filters or complementary totals. For scaled
    -- items the last option is unassessable and cannot unlock a small sample.
    select jsonb_object_agg(d.audience,d.questions) into data from (
      select m.audience,jsonb_object_agg(m.question::text,m.options) as questions from (
        select audience,question,jsonb_object_agg(case choice when -1 then 'base' else choice::text end,votes) as options from public.evaluation_counts
        where round_id=p_id group by audience,question
          having sum(votes) filter(where case when question in (2,3,20) then choice=-1
            when question between 4 and 18 then choice<5 else true end)>=case audience when 'coach' then 3 else 5 end
      ) m group by m.audience
    ) d;
    return jsonb_build_object('id',p_id,'counts',coalesce(data,'{}'::jsonb),'notes',r.notes,
      'usage',r.usage_summary,'revision',r.revision,'removed',r.comments_removed);
  elsif p_action='comments' then
    select jsonb_agg(jsonb_build_object('role',c.audience,'question',c.question,'text',c.body) order by c.id)
      into data from public.evaluation_comments c where c.round_id=p_id and c.audience in (
        select audience from public.evaluation_counts where round_id=p_id and question=1 group by audience having sum(votes)>=case audience when 'coach' then 3 else 5 end
      );
    return jsonb_build_object('comments',coalesce(data,'[]'::jsonb));
  elsif p_action='notes' then
    if jsonb_typeof(p_payload->'notes') is distinct from 'object' or exists(
      select from jsonb_each(p_payload->'notes') f where f.key not in ('benefit','barrier','resources','followup')
        or jsonb_typeof(f.value)<>'string' or char_length(f.value#>>'{}')>300
    ) then raise exception 'notes' using errcode='22023'; end if;
    update public.evaluation_rounds set notes=p_payload->'notes', revision=revision+1 where id=p_id and revision=(p_payload->>'revision')::int;
    if not found then raise exception 'conflict' using errcode='P0001'; end if;
    return jsonb_build_object('saved',true);
  elsif p_action='purge' then
    delete from public.evaluation_comments where round_id=p_id;
    delete from public.evaluation_participants where round_id=p_id;
    update public.evaluation_rounds set comments_removed=true where id=p_id;
    return jsonb_build_object('removed',true);
  end if;
  raise exception 'action' using errcode='22023';
end $$;
revoke all on function public.simkoll_evaluation(text,text,uuid,integer,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.simkoll_evaluation(text,text,uuid,integer,uuid,jsonb) to service_role;
commit;
