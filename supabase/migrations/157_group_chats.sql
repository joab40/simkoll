begin;

create table if not exists public.group_chats (
  id uuid primary key,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  revision integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.group_chat_members (
  group_id uuid not null references public.group_chats(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete cascade,
  coach_id uuid references public.coach_accounts(id) on delete cascade,
  read_seq bigint not null default 0,
  check (num_nonnulls(profile_id, coach_id) = 1),
  unique (group_id, profile_id),
  unique (group_id, coach_id)
);

create index if not exists group_chat_members_profile on public.group_chat_members(profile_id) where profile_id is not null;
create index if not exists group_chat_members_coach on public.group_chat_members(coach_id) where coach_id is not null;

create table if not exists public.group_chat_messages (
  id uuid primary key,
  seq bigint generated always as identity,
  group_id uuid not null references public.group_chats(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete cascade,
  coach_id uuid references public.coach_accounts(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp(),
  check (num_nonnulls(profile_id, coach_id) = 1)
);

create index if not exists group_chat_messages_timeline on public.group_chat_messages(group_id, seq desc);

alter table public.group_chats enable row level security;
alter table public.group_chat_members enable row level security;
alter table public.group_chat_messages enable row level security;
revoke all on public.group_chats, public.group_chat_members, public.group_chat_messages from public, anon, authenticated;
grant select, insert, update, delete on public.group_chats, public.group_chat_members, public.group_chat_messages to service_role;
grant usage on sequence public.group_chat_messages_seq_seq to service_role;

create or replace function public.group_chat_member(p_group uuid, p_role text, p_actor uuid)
returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.group_chat_members m where m.group_id = p_group
      and ((p_role = 'coach' and m.coach_id = p_actor) or (p_role = 'swimmer' and m.profile_id = p_actor))
  );
$$;

create or replace function public.group_chat_list(p_role text, p_actor uuid)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'name', g.name, 'revision', g.revision, 'lastSequence', coalesce(latest.seq, 0),
    'lastActivityAt', coalesce(latest.created_at, g.created_at), 'memberCount', participants.count, 'unread', unseen.count
  ) order by coalesce(latest.created_at, g.created_at) desc, g.id), '[]'::jsonb)
  from public.group_chat_members me
  join public.group_chats g on g.id = me.group_id
  left join lateral (
    select seq, created_at from public.group_chat_messages where group_id = g.id order by seq desc limit 1
  ) latest on true
  cross join lateral (select count(*) from public.group_chat_members where group_id = g.id) participants
  cross join lateral (
    select count(*) from (
      select 1 from public.group_chat_messages msg where msg.group_id = g.id and msg.seq > me.read_seq
        and (msg.profile_id is distinct from me.profile_id or msg.coach_id is distinct from me.coach_id)
      limit 100
    ) pending
  ) unseen
  where (p_role = 'coach' and me.coach_id = p_actor) or (p_role = 'swimmer' and me.profile_id = p_actor);
$$;

create or replace function public.group_chat_thread(p_group uuid, p_role text, p_actor uuid, p_after bigint, p_before bigint, p_revision integer)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare room public.group_chats; members jsonb; message_page jsonb; has_more boolean;
begin
  select * into room from public.group_chats where id = p_group;
  if not found or not public.group_chat_member(p_group, p_role, p_actor) then
    raise sqlstate 'PT404' using message = 'Gruppen är inte längre tillgänglig.';
  end if;

  if room.revision is distinct from p_revision then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', coalesce(m.coach_id, m.profile_id), 'role', case when m.coach_id is null then 'swimmer' else 'coach' end,
      'name', coalesce(c.display_name, s.display_name), 'emoji', s.emoji
    ) order by coalesce(c.display_name, s.display_name)), '[]'::jsonb) into members
    from public.group_chat_members m
    left join public.profiles s on s.id = m.profile_id
    left join public.coach_accounts c on c.id = m.coach_id
    where m.group_id = p_group;
  end if;

  with candidates as (
    (select msg.* from public.group_chat_messages msg where msg.group_id = p_group and p_after is null
      and (p_before is null or msg.seq < p_before) order by msg.seq desc limit 41)
    union all
    (select msg.* from public.group_chat_messages msg where msg.group_id = p_group and msg.seq > p_after
      order by msg.seq asc limit 41)
  ), page as (
    select * from candidates order by case when p_after is null then -seq else seq end limit 40
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', msg.id, 'seq', msg.seq, 'content', msg.content, 'createdAt', msg.created_at,
    'senderRole', case when msg.coach_id is null then 'swimmer' else 'coach' end,
    'senderName', coalesce(c.display_name, s.display_name), 'emoji', s.emoji,
    'own', coalesce(case when p_role = 'coach' then msg.coach_id = p_actor else msg.profile_id = p_actor end, false)
  ) order by msg.seq), '[]'::jsonb), (select count(*) > 40 from candidates)
  into message_page, has_more
  from page msg left join public.profiles s on s.id = msg.profile_id
  left join public.coach_accounts c on c.id = msg.coach_id;

  return jsonb_build_object('group', jsonb_build_object('id', room.id, 'name', room.name, 'revision', room.revision),
    'members', members, 'messages', message_page, 'hasMore', has_more);
end;
$$;

create or replace function public.group_chat_manage(p_group uuid, p_coach uuid, p_action text, p_revision integer, p_name text, p_swimmers uuid[], p_coaches uuid[])
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare room public.group_chats;
begin
  if not exists (select 1 from public.coach_accounts where id = p_coach and status = 'active') then
    raise sqlstate 'PT403' using message = 'Logga in som tränare för att hantera grupper.';
  end if;

  if p_action = 'create' then
    insert into public.group_chats (id, name) values (p_group, p_name) on conflict (id) do nothing returning * into room;
    if not found then
      if not public.group_chat_member(p_group, 'coach', p_coach) then
        raise sqlstate 'PT404' using message = 'Gruppen är inte längre tillgänglig.';
      end if;
      return jsonb_build_object('id', p_group);
    end if;
  else
    select * into room from public.group_chats where id = p_group for update;
    if not found or not public.group_chat_member(p_group, 'coach', p_coach) then
      raise sqlstate 'PT404' using message = 'Gruppen är inte längre tillgänglig.';
    end if;
    if room.revision is distinct from p_revision then
      raise sqlstate 'PT409' using message = 'Gruppen har uppdaterats. Öppna inställningarna igen för att se de senaste ändringarna.';
    end if;
    if p_action = 'delete' then
      delete from public.group_chats where id = p_group;
      return jsonb_build_object('id', p_group);
    end if;
    if p_action is distinct from 'update' then
      raise sqlstate 'PT400' using message = 'Okänd gruppåtgärd.';
    end if;
    update public.group_chats set name = p_name, revision = revision + 1 where id = p_group;
  end if;

  p_swimmers := coalesce(p_swimmers, '{}'::uuid[]);
  p_coaches := array_append(coalesce(p_coaches, '{}'::uuid[]), p_coach);
  if exists (
    select 1 from unnest(p_swimmers) id where not exists (
      select 1 from public.profiles s where s.id = id.id and s.active and s.approval_status = 'approved'
    )
  ) or exists (
    select 1 from unnest(p_coaches) id where not exists (
      select 1 from public.coach_accounts c where c.id = id.id and c.status = 'active'
    )
  ) then
    raise sqlstate 'PT400' using message = 'En vald deltagare är inte längre aktiv. Uppdatera deltagarlistan.';
  end if;

  delete from public.group_chat_members where group_id = p_group and (
    (profile_id is not null and not (profile_id = any(p_swimmers))) or
    (coach_id is not null and not (coach_id = any(p_coaches)))
  );
  insert into public.group_chat_members (group_id, profile_id) select p_group, unnest(p_swimmers) on conflict do nothing;
  insert into public.group_chat_members (group_id, coach_id) select p_group, unnest(p_coaches) on conflict do nothing;
  return jsonb_build_object('id', p_group);
end;
$$;

create or replace function public.group_chat_send(p_group uuid, p_role text, p_actor uuid, p_id uuid, p_content text)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare msg public.group_chat_messages; written boolean;
begin
  -- Serialize sends and membership changes within the same group.
  perform 1 from public.group_chats where id = p_group for update;
  if not found or not public.group_chat_member(p_group, p_role, p_actor) then
    raise sqlstate 'PT404' using message = 'Gruppen är inte längre tillgänglig.';
  end if;
  insert into public.group_chat_messages (id, group_id, profile_id, coach_id, content)
    values (p_id, p_group, case when p_role = 'swimmer' then p_actor end, case when p_role = 'coach' then p_actor end, p_content)
    on conflict (id) do nothing returning * into msg;
  written := found;
  if not written then
    select * into msg from public.group_chat_messages where id = p_id and group_id = p_group
      and ((p_role = 'coach' and coach_id = p_actor) or (p_role = 'swimmer' and profile_id = p_actor));
    if not found or msg.content is distinct from p_content then
      raise sqlstate 'PT409' using message = 'Meddelandet kunde inte skickas igen.';
    end if;
  end if;
  return jsonb_build_object('written', written, 'message', jsonb_build_object(
    'id', msg.id, 'seq', msg.seq, 'content', msg.content, 'createdAt', msg.created_at, 'senderRole', p_role, 'own', true
  ));
end;
$$;

create or replace function public.group_chat_read(p_group uuid, p_role text, p_actor uuid, p_seq bigint)
returns bigint language plpgsql set search_path = public, pg_temp as $$
declare seen bigint;
begin
  update public.group_chat_members m set read_seq = greatest(m.read_seq, (
    select seq from public.group_chat_messages where group_id = p_group and seq <= p_seq order by seq desc limit 1
  )) where m.group_id = p_group and ((p_role = 'coach' and m.coach_id = p_actor) or (p_role = 'swimmer' and m.profile_id = p_actor))
  returning read_seq into seen;
  if not found then raise sqlstate 'PT404' using message = 'Gruppen är inte längre tillgänglig.'; end if;
  return seen;
end;
$$;

create or replace function public.group_chat_push_devices(p_group uuid, p_message uuid)
returns table (id uuid, profile_id uuid, coach_id uuid, subscription jsonb) language sql stable set search_path = public, pg_temp as $$
  select d.id, d.profile_id, d.coach_id, d.subscription
  from public.group_chat_messages msg
  join public.group_chat_members m on m.group_id = msg.group_id and m.read_seq < msg.seq
  join public.push_subscriptions d on d.profile_id = m.profile_id or d.coach_id = m.coach_id
  left join public.profiles s on s.id = m.profile_id
  left join public.coach_accounts c on c.id = m.coach_id
  where msg.id = p_message and msg.group_id = p_group and d.private_messages
    and (msg.profile_id is distinct from m.profile_id or msg.coach_id is distinct from m.coach_id)
    and ((s.active and s.approval_status = 'approved') or c.status = 'active');
$$;

revoke all on function public.group_chat_member(uuid,text,uuid), public.group_chat_list(text,uuid),
  public.group_chat_thread(uuid,text,uuid,bigint,bigint,integer), public.group_chat_manage(uuid,uuid,text,integer,text,uuid[],uuid[]),
  public.group_chat_send(uuid,text,uuid,uuid,text), public.group_chat_read(uuid,text,uuid,bigint),
  public.group_chat_push_devices(uuid,uuid) from public, anon, authenticated;
grant execute on function public.group_chat_member(uuid,text,uuid), public.group_chat_list(text,uuid),
  public.group_chat_thread(uuid,text,uuid,bigint,bigint,integer), public.group_chat_manage(uuid,uuid,text,integer,text,uuid[],uuid[]),
  public.group_chat_send(uuid,text,uuid,uuid,text), public.group_chat_read(uuid,text,uuid,bigint),
  public.group_chat_push_devices(uuid,uuid) to service_role;

commit;
