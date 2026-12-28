-- Requires 208. Installation does not invite anyone or open a round.
begin;
alter table public.evaluation_rounds
  add column if not exists title text,
  add column if not exists forms jsonb,
  add column if not exists invitation_key uuid;

-- The original selection is reusable. No receipt, response or ticket on this list.
create table if not exists public.evaluation_recipients (
  round_id uuid not null references public.evaluation_rounds on delete cascade,
  audience text not null check (audience in ('swimmer','coach')),
  actor_id uuid not null,
  primary key(round_id,audience,actor_id)
);
-- Tests have no round, ticket or submission endpoint.
create table if not exists public.evaluation_tests (
  profile_id uuid primary key references public.profiles on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  sender uuid not null references public.coach_accounts on delete cascade,
  title text not null, questions jsonb not null, until_date date not null
);
create table if not exists public.evaluation_templates (
  owner_id uuid primary key references public.coach_accounts on delete cascade,
  title text not null, forms jsonb not null
);
alter table public.evaluation_recipients enable row level security;
alter table public.evaluation_tests enable row level security;
alter table public.evaluation_templates enable row level security;
revoke all on public.evaluation_recipients,public.evaluation_tests,public.evaluation_templates
  from public,anon,authenticated,service_role;

create or replace function public.simkoll_evaluation_people(manager uuid)
returns table (kind text, actor uuid, label text, team text)
language sql stable set search_path = '' as $$
  select case when p.is_test_profile or c.id=manager then 'test' else 'swimmer' end,
    p.id,p.display_name::text,p.training_group::text
    from public.profiles p left join public.coach_accounts c on c.linked_profile_id=p.id
    where p.active and p.approval_status='approved'
      and (c.id is null or c.id=manager or p.is_test_profile)
  union all
  select 'coach',c.id,c.display_name::text,null::text from public.coach_accounts c
    where c.status='active' and c.role in ('coach','head_coach','superadmin')
$$;
revoke all on function public.simkoll_evaluation_people(uuid) from public,anon,authenticated,service_role;

-- Deterministic only within a single open round. Only the hash of the bearer is
-- passed to 208. Neither the bearer nor the account is written to response data.
create or replace function public.simkoll_evaluation_ticket(secret uuid,kind text,actor uuid)
returns text language sql immutable strict set search_path = '' as $$
  select encode(sha256(convert_to(secret::text||':'||kind||':'||actor::text,'UTF8')),'hex')
$$;
revoke all on function public.simkoll_evaluation_ticket(uuid,text,uuid) from public,anon,authenticated,service_role;

create or replace function public.simkoll_evaluation_forget_key()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.closed_on is not null then new.invitation_key:=null; end if;
  return new;
end $$;
revoke all on function public.simkoll_evaluation_forget_key() from public,anon,authenticated,service_role;
drop trigger if exists evaluation_forget_key on public.evaluation_rounds;
create trigger evaluation_forget_key before update of closed_on on public.evaluation_rounds
  for each row execute function public.simkoll_evaluation_forget_key();

create or replace function public.simkoll_evaluation_delivery(
  p_action text, p_token text default null, p_coach uuid default null, p_ver int default null,
  p_id uuid default null, p_payload jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (clock_timestamp() at time zone 'Europe/Stockholm')::date;
  r public.evaluation_rounds%rowtype;
  who uuid; audience_role text; is_test boolean; is_linked boolean; bearer text;
  data jsonb; result jsonb; ids jsonb; n int; role_key text;
  forms_in jsonb:=p_payload->'forms';
  heading text:=trim(p_payload->>'title');
begin
  if p_action='status' then
    -- No generic links, even on an older homepage, for targeted rounds.
    return jsonb_build_object('open',exists(select from public.evaluation_rounds
      where forms is null and closed_on is null and until_date>=today));
  elsif p_action='invitation' then
    if p_coach is not null then
      audience_role:='coach';
      select id into who from public.coach_accounts where id=p_coach and session_version=p_ver
        and status='active' and role in ('coach','head_coach','superadmin');
    else
      audience_role:='swimmer';
      select p.id,p.is_test_profile,exists(select from public.coach_accounts c where c.linked_profile_id=p.id)
        into who,is_test,is_linked
        from public.profile_sessions s join public.profiles p on p.id=s.profile_id
        where s.token_hash=p_token and s.expires_at>now() and p.active and p.approval_status='approved';
    end if;
    if who is null then return '{}'::jsonb; end if;
    if is_test or is_linked then
      select jsonb_build_object('id',t.id,'test',true,'role','swimmer','version',1,
        'until',t.until_date,'title',t.title,'questions',t.questions) into data
        from public.evaluation_tests t join public.coach_accounts c on c.id=t.sender
        where t.profile_id=who and t.until_date>=today and c.status='active' and c.role='superadmin'
          and (is_test or c.linked_profile_id=who);
      return jsonb_build_object('invitation',data);
    end if;
    select * into r from public.evaluation_rounds where closed_on is null and until_date>=today
      order by seq desc limit 1;
    if not found then return '{}'::jsonb; end if;
    if r.forms is null then return jsonb_build_object('paper',true); end if;
    if not exists(select from public.evaluation_recipients a where a.round_id=r.id
        and a.audience=audience_role and a.actor_id=who) then return '{}'::jsonb; end if;
    bearer:=public.simkoll_evaluation_ticket(r.invitation_key,audience_role,who);
    if not exists(select from public.evaluation_participants v where v.round_id=r.id and not v.submitted
        and v.ticket_hash=encode(sha256(convert_to(bearer,'UTF8')),'hex')) then return '{}'::jsonb; end if;
    return jsonb_build_object('invitation',jsonb_build_object('id',r.id,'version',r.version,
      'role',audience_role,'ticket',bearer,'title',r.title,'questions',r.forms->audience_role,
      'from',r.period_start,'to',r.period_end,'until',r.until_date));
  end if;

  if not exists(select from public.coach_accounts c where c.id=p_coach and c.status='active'
      and c.session_version=p_ver and c.role='superadmin') then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_action='manage' then
    -- A deadline is effective even before housekeeping. Never expose a key or
    -- per-recipient participation in any administrative response.
    update public.evaluation_rounds set closed_on=until_date
      where closed_on is null and until_date<today and forms is not null;
    delete from public.evaluation_participants a using public.evaluation_rounds b
      where a.round_id=b.id and b.closed_on is not null and b.forms is not null;
    delete from public.evaluation_tests where until_date<today;
    result:=public.simkoll_evaluation('manage',null,p_coach,p_ver);
    select jsonb_agg(e.value||jsonb_build_object('seq',s.seq,'title',s.title,'forms',s.forms) order by s.seq desc)
      into data from jsonb_array_elements(result->'rounds') e join public.evaluation_rounds s
        on s.id=(e.value->>'id')::uuid;
    return result||jsonb_build_object('delivery',true,'rounds',coalesce(data,'[]'::jsonb),
      'testing',(select count(*) from public.evaluation_tests where until_date>=today),
      'template',(select jsonb_build_object('title',title,'forms',forms) from public.evaluation_templates where owner_id=p_coach));
  elsif p_action='recipients' then
    select jsonb_agg(jsonb_build_object('id',a.actor,'role',a.kind,'name',a.label,'groupId',a.team,
      'testingUntil',t.until_date,'selected',b.actor_id is not null) order by a.label,a.actor)
      into data from public.simkoll_evaluation_people(p_coach) a
      left join public.evaluation_tests t on a.kind='test' and t.profile_id=a.actor and t.until_date>=today
      left join public.evaluation_recipients b on b.round_id=p_id and b.actor_id=a.actor and b.audience=a.kind;
    return jsonb_build_object('people',coalesce(data,'[]'::jsonb));
  elsif p_action='delete' then
    select * into r from public.evaluation_rounds where id=p_id for update;
    if not found then raise exception 'unknown round' using errcode='P0002'; end if;
    if (r.closed_on is null and r.until_date>=today) or (p_payload->>'seq')::bigint is distinct from r.seq
      or (p_payload->>'revision')::int is distinct from r.revision or p_payload->'confirm' is distinct from 'true'::jsonb then
      raise exception 'conflict' using errcode='P0001';
    end if;
    delete from public.evaluation_participants where round_id=p_id;
    delete from public.evaluation_comments where round_id=p_id;
    delete from public.evaluation_counts where round_id=p_id;
    delete from public.evaluation_rounds where id=p_id;
    return jsonb_build_object('deleted',true);
  end if;

  if p_action in ('save-template','open-selected','send-test') then
    if jsonb_typeof(p_payload->'title') is distinct from 'string' or char_length(heading) not between 1 and 80 then
      raise exception 'title' using errcode='22023';
    end if;
    foreach role_key in array array['swimmer','coach'] loop
      if jsonb_typeof(forms_in->role_key) is distinct from 'array' or jsonb_array_length(forms_in->role_key)<>23
        or exists(select from jsonb_array_elements(forms_in->role_key) q
          where jsonb_typeof(q.value)<>'string' or char_length(trim(q.value#>>'{}')) not between 1 and 240)
        then raise exception 'questions' using errcode='22023';
      end if;
    end loop;
    if p_action in ('save-template','send-test') then
      insert into public.evaluation_templates(owner_id,title,forms) values(p_coach,heading,forms_in)
        on conflict(owner_id) do update set title=excluded.title,forms=excluded.forms;
      if p_action='save-template' then return jsonb_build_object('saved',true); end if;
    end if;
  end if;
  if p_payload->'confirm' is distinct from 'true'::jsonb then raise exception 'confirm' using errcode='22023'; end if;
  if p_action in ('send-test','stop-test') then
    ids:=p_payload->'ids';
    if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids) not between 1 and 300
      or jsonb_array_length(ids)<>(select count(*) from public.simkoll_evaluation_people(p_coach) a
        where a.kind='test' and ids ? a.actor::text) then raise exception 'test accounts' using errcode='22023'; end if;
    if p_action='send-test' then
      insert into public.evaluation_tests(profile_id,sender,title,questions,until_date)
        select v.value::uuid,p_coach,heading,forms_in->'swimmer',today+6 from jsonb_array_elements_text(ids) v
        on conflict(profile_id) do update set id=excluded.id,sender=excluded.sender,title=excluded.title,
          questions=excluded.questions,until_date=excluded.until_date;
    else
      delete from public.evaluation_tests where ids ? profile_id::text;
    end if;
    return jsonb_build_object('count',jsonb_array_length(ids),'until',today+6);
  end if;

  if p_action='open-selected' then
    lock table public.evaluation_rounds in share row exclusive mode;
    select * into r from public.evaluation_rounds order by seq desc limit 1;
    if r.id is distinct from p_id or (r.closed_on is null and r.until_date>=today) then
      raise exception 'conflict' using errcode='P0001';
    end if;
    if (p_payload->>'until')::date>today+90 then raise exception 'dates' using errcode='22023'; end if;
    n:=0;
    foreach role_key in array array['swimmer','coach'] loop
      ids:=p_payload->'targets'->role_key;
      if jsonb_typeof(ids) is distinct from 'array' or jsonb_array_length(ids)>300
        or jsonb_array_length(ids) between 1 and (case role_key when 'coach' then 2 else 4 end)
        or jsonb_array_length(ids)<>(select count(*) from public.simkoll_evaluation_people(p_coach) a
          where a.kind=role_key and ids ? a.actor::text)
        then raise exception 'recipients' using errcode='22023';
      end if;
      n:=n+jsonb_array_length(ids);
    end loop;
    if n=0 then raise exception 'empty' using errcode='22023'; end if;
    update public.evaluation_rounds set closed_on=until_date where closed_on is null and until_date<today;
    insert into public.evaluation_rounds(period_start,period_end,opened_on,until_date,swimmers,coaches,title,forms,invitation_key)
      values ((p_payload->>'from')::date,(p_payload->>'to')::date,today,(p_payload->>'until')::date,
        jsonb_array_length(p_payload->'targets'->'swimmer'),jsonb_array_length(p_payload->'targets'->'coach'),
        heading,forms_in,gen_random_uuid()) returning * into r;
    delete from public.evaluation_participants where round_id<>r.id;
    insert into public.evaluation_recipients(round_id,audience,actor_id)
      select r.id,t.key,v.value::uuid from jsonb_each(p_payload->'targets') t
        cross join lateral jsonb_array_elements_text(t.value) v;
    insert into public.evaluation_participants(round_id,audience,ticket_hash)
      select r.id,a.audience,encode(sha256(convert_to(
        public.simkoll_evaluation_ticket(r.invitation_key,a.audience,a.actor_id),'UTF8')),'hex')
      from public.evaluation_recipients a where a.round_id=r.id;
    if p_payload->'usage'='true'::jsonb and r.swimmers>=5 then
      with cohort as (
        select p.id,p.training_group from public.profiles p join public.evaluation_recipients a
          on a.actor_id=p.id and a.round_id=r.id and a.audience='swimmer'
      ), activity as (
        select a.profile_id,a.activity_date from public.profile_daily_activity a join cohort c on c.id=a.profile_id
          where a.activity_date between r.period_start and r.period_end
      ), feedback as (
        select f.profile_id from public.responses f join cohort c on c.id=f.profile_id
          where f.activity_date between r.period_start and r.period_end and f.day_type='after' and not coalesce(f.competition,false)
      )
      select jsonb_build_object(
        'selected',true,'groups',count(distinct training_group),'profiles',count(*),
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
  raise exception 'action' using errcode='22023';
end $$;
revoke all on function public.simkoll_evaluation_delivery(text,text,uuid,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.simkoll_evaluation_delivery(text,text,uuid,integer,uuid,jsonb) to service_role;
commit;
