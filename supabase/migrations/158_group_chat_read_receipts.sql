begin;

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
    'senderId', coalesce(msg.coach_id, msg.profile_id),
    'senderName', coalesce(c.display_name, s.display_name), 'emoji', s.emoji,
    'own', coalesce(case when p_role = 'coach' then msg.coach_id = p_actor else msg.profile_id = p_actor end, false)
  ) order by msg.seq), '[]'::jsonb), (select count(*) > 40 from candidates)
  into message_page, has_more
  from page msg left join public.profiles s on s.id = msg.profile_id
  left join public.coach_accounts c on c.id = msg.coach_id;

  return jsonb_build_object('group', jsonb_build_object('id', room.id, 'name', room.name, 'revision', room.revision),
    'members', members, 'messages', message_page, 'hasMore', has_more,
    -- Read positions also change when there are no new messages or roster changes.
    'readPositions', (
      select coalesce(jsonb_object_agg(
        case when m.coach_id is null then 'swimmer:' || m.profile_id else 'coach:' || m.coach_id end,
        m.read_seq
      ), '{}'::jsonb)
      from public.group_chat_members m
      where m.group_id = p_group and m.read_seq > 0
    ));
end;
$$;

revoke all on function public.group_chat_thread(uuid,text,uuid,bigint,bigint,integer) from public, anon, authenticated;
grant execute on function public.group_chat_thread(uuid,text,uuid,bigint,bigint,integer) to service_role;

commit;
