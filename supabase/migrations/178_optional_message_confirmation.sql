-- Run this entire file after SQL 176 or 177. Includes the 177 prerequisites.
-- Existing confirmation requests stay active. New messages opt in.
begin;
alter table public.open_chat_messages add column if not exists important boolean not null default false
  check (not important or (sender_role = 'coach' and visibility = 'group'));
alter table public.private_messages add column if not exists important boolean not null default false
  check (not important or (sender_role = 'coach' and recipient_role = 'swimmer'));

create table if not exists public.message_confirmations (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  group_id uuid references public.open_chat_messages(id) on delete cascade,
  private_id uuid references public.private_messages(id) on delete cascade,
  confirmed_at timestamptz,
  check (num_nonnulls(group_id,private_id) = 1),
  unique (group_id, profile_id),
  unique (private_id, profile_id)
);
create index if not exists message_confirmations_profile on public.message_confirmations(profile_id);
alter table public.message_confirmations enable row level security;
revoke all on public.message_confirmations from public, anon, authenticated;
grant select,insert,update,delete on public.message_confirmations to service_role;

-- Capture recipients as part of the insert. New members owe no old confirmations.
create or replace function public.capture_message_recipients() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'open_chat_messages' then
    insert into public.message_confirmations(group_id, profile_id)
    select new.id, p.id from public.profiles p
    where p.active and p.approval_status = 'approved' and not p.is_test_profile
      and (new.target_groups is null or p.training_group = any(new.target_groups));
  else
    insert into public.message_confirmations(private_id, profile_id)
    select new.id, p.id from public.profiles p where p.id = new.recipient_profile_id
      and p.active and p.approval_status = 'approved' and not p.is_test_profile;
  end if;
  return new;
end;
$$;
alter table public.open_chat_messages add column if not exists requires_confirmation boolean not null default false
  check (not requires_confirmation or important);
update public.open_chat_messages m set requires_confirmation=true
  where important and not requires_confirmation and exists
    (select 1 from public.message_confirmations c where c.group_id=m.id);
alter table public.private_messages add column if not exists requires_confirmation boolean not null default false
  check (not requires_confirmation or important);
update public.private_messages m set requires_confirmation=true
  where important and not requires_confirmation and exists
    (select 1 from public.message_confirmations c where c.private_id=m.id);
drop trigger if exists important_group_recipients on public.open_chat_messages;
create trigger important_group_recipients after insert on public.open_chat_messages
  for each row when (new.requires_confirmation) execute function public.capture_message_recipients();
drop trigger if exists important_private_recipients on public.private_messages;
create trigger important_private_recipients after insert on public.private_messages
  for each row when (new.requires_confirmation) execute function public.capture_message_recipients();

-- Recheck access after group changes, deactivation, soft deletion or channel closure.
create or replace view public.visible_message_confirmations with (security_invoker = true) as
select c.profile_id, p.display_name, p.emoji, p.training_group, c.confirmed_at,
  m.id as message_id, 'group'::text as kind, m.created_at, m.content, m.image_count, null::uuid as question_id
from public.message_confirmations c
join public.profiles p on p.id=c.profile_id and p.active and p.approval_status='approved' and not p.is_test_profile
join public.open_chat_messages m on m.id=c.group_id and m.important and m.deleted_at is null
  and m.sender_role='coach' and m.visibility='group' and (m.target_groups is null or p.training_group=any(m.target_groups))
where exists (select 1 from public.app_settings where setting_key='webapp' and setting_value #> '{openChat,enabled}'='true'::jsonb)
union all
select c.profile_id, p.display_name, p.emoji, p.training_group, c.confirmed_at,
  m.id, 'private', m.created_at, m.content, m.image_count, m.reply_to_open_chat_id
from public.message_confirmations c
join public.profiles p on p.id=c.profile_id and p.active and p.approval_status='approved' and not p.is_test_profile
join public.private_messages m on m.id=c.private_id and m.important and m.recipient_profile_id=p.id
  and m.sender_role='coach' and m.recipient_role='swimmer';
revoke all on public.visible_message_confirmations from public, anon, authenticated;
grant select on public.visible_message_confirmations to service_role;

-- The inbox is independent of chat pagination. Confirmed messages need only an id.
create or replace function public.important_message_inbox(p_profile uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'confirmed', coalesce(jsonb_agg(kind || ':' || message_id::text)
      filter (where confirmed_at is not null), '[]'::jsonb),
    'pending', coalesce(jsonb_agg(jsonb_build_object(
      'id',message_id, 'kind',kind, 'createdAt',created_at, 'content',content, 'imageCount',image_count,
      'thread',case when kind='private' then jsonb_build_object(
        'kind',case when question_id is null then 'direct' else 'question' end,'id',coalesce(question_id,p_profile)) end
    ) order by created_at desc, message_id desc) filter (where confirmed_at is null), '[]'::jsonb)
  ) from public.visible_message_confirmations where profile_id=p_profile;
$$;
revoke all on function public.important_message_inbox(uuid) from public, anon, authenticated;
grant execute on function public.important_message_inbox(uuid) to service_role;

create or replace function public.confirm_important_message(p_profile uuid, p_kind text, p_id uuid)
returns boolean language sql set search_path = '' as $$
  with saved as (
    update public.message_confirmations c set confirmed_at = coalesce(c.confirmed_at, now())
    where c.profile_id=p_profile and ((p_kind='group' and c.group_id=p_id) or (p_kind='private' and c.private_id=p_id))
      and exists (select 1 from public.visible_message_confirmations v
        where v.profile_id=p_profile and v.kind=p_kind and v.message_id=p_id)
    returning 1
  ) select exists (select 1 from saved);
$$;

-- An omitted id is used only for the coach assistant's latest group announcement.
create or replace function public.important_message_details(p_kind text, p_id uuid, p_groups text[])
returns table(message_id uuid, sent_at timestamptz, recipient_count integer, confirmed_count integer, missing jsonb)
language sql stable set search_path = '' as $$
  select v.message_id, v.created_at, count(*)::integer, count(v.confirmed_at)::integer,
    coalesce(jsonb_agg(jsonb_build_object('id',v.profile_id,'displayName',v.display_name,'emoji',v.emoji)
      order by lower(v.display_name),v.profile_id) filter (where v.confirmed_at is null),'[]'::jsonb)
  from public.visible_message_confirmations v
  where v.kind=p_kind and (v.message_id=p_id or (p_id is null and p_kind='group'))
    and (p_groups is null or coalesce(nullif(v.training_group,''),'without-group')=any(p_groups))
  group by v.message_id,v.created_at order by v.created_at desc,v.message_id desc limit 1;
$$;
revoke all on function public.confirm_important_message(uuid,text,uuid), public.important_message_details(text,uuid,text[]) from public, anon, authenticated;
grant execute on function public.confirm_important_message(uuid,text,uuid), public.important_message_details(text,uuid,text[]) to service_role;

-- Albums publish with the same recipient trigger as text. Keep older clients working.
drop function if exists public.publish_coach_info_album(uuid,text,integer,text,text[]);
drop function if exists public.publish_coach_info_album(uuid,text,integer,text,text[],boolean);
create or replace function public.publish_coach_info_album(
  p_id uuid, p_owner text, p_count integer, p_content text, p_groups text[], p_important boolean default false,
  p_requires_confirmation boolean default false
) returns setof public.open_chat_messages
language sql set search_path = '' as $$
  with ready as (
    delete from public.coach_info_uploads
    where id = p_id and owner_key = p_owner and owner_key not like 'private:%' and uploaded = image_count
      and image_count = p_count and expires_at > now()
    returning id, image_count
  )
  insert into public.open_chat_messages (id, sender_role, visibility, content, target_groups, image_count, important, requires_confirmation)
  select id, 'coach', 'group', p_content, p_groups, image_count, p_important, p_requires_confirmation from ready
  returning *;
$$;
revoke all on function public.publish_coach_info_album(uuid,text,integer,text,text[],boolean,boolean) from public, anon, authenticated;
grant execute on function public.publish_coach_info_album(uuid,text,integer,text,text[],boolean,boolean) to service_role;
drop function if exists public.publish_private_message_album(uuid,text,integer,text,uuid,uuid);
drop function if exists public.publish_private_message_album(uuid,text,integer,text,uuid,uuid,boolean);
create or replace function public.publish_private_message_album(
  p_id uuid, p_owner text, p_count integer, p_content text, p_recipient uuid, p_question uuid, p_important boolean default false,
  p_requires_confirmation boolean default false
) returns setof public.private_messages
language sql set search_path = '' as $$
  with ready as (
    delete from public.coach_info_uploads
    where id = p_id and owner_key = p_owner and owner_key like 'private:%'
      and uploaded = image_count and image_count = p_count and expires_at > now()
      and exists (select 1 from public.profiles where id = p_recipient and active and approval_status = 'approved')
      and (p_question is null or exists (select 1 from public.open_chat_messages
        where id = p_question and sender_role = 'swimmer' and sender_profile_id = p_recipient))
    returning id, image_count
  )
  insert into public.private_messages
    (id, sender_role, recipient_role, recipient_profile_id, reply_to_open_chat_id, content, image_count, important, requires_confirmation)
  select id, 'coach', 'swimmer', p_recipient, p_question, p_content, image_count, p_important, p_requires_confirmation from ready
  returning *;
$$;
revoke all on function public.publish_private_message_album(uuid,text,integer,text,uuid,uuid,boolean,boolean) from public, anon, authenticated;
grant execute on function public.publish_private_message_album(uuid,text,integer,text,uuid,uuid,boolean,boolean) to service_role;
notify pgrst, 'reload schema';
commit;

select 'SQL 178 klar' as status;
