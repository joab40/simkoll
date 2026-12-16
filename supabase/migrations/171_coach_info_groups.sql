begin;

-- NULL keeps existing announcements visible to all. Restricted messages
-- follow current membership, like the training plan and daily workouts.
alter table public.open_chat_messages add column if not exists target_groups text[];
alter table public.open_chat_messages drop constraint if exists open_chat_target_groups_check;
alter table public.open_chat_messages add constraint open_chat_target_groups_check check (
  target_groups is null or (
    sender_role = 'coach' and visibility = 'group'
    and cardinality(target_groups) between 1 and 200
    and array_position(target_groups, null) is null
  )
);

create or replace function public.open_chat_engagement_totals(p_message_ids uuid[], p_profile_id uuid)
returns table (message_id uuid, seen_count integer, like_count integer, seen boolean, liked boolean)
language sql stable set search_path = ''
as $$
  select m.id, count(e.profile_id)::integer, count(*) filter (where e.liked)::integer,
    coalesce(bool_or(e.profile_id = p_profile_id), false),
    coalesce(bool_or(e.profile_id = p_profile_id and e.liked), false)
  from public.open_chat_messages m
  left join public.open_chat_engagement e on e.message_id = m.id
    and (m.target_groups is null or exists (
      select 1 from public.profiles reader where reader.id = e.profile_id
        and reader.active and reader.approval_status = 'approved'
        and reader.training_group = any(m.target_groups)
    ))
  where m.id = any(p_message_ids) and m.sender_role = 'coach'
    and m.visibility = 'group' and m.deleted_at is null
    and (m.target_groups is null or p_profile_id is null or exists (
      select 1 from public.profiles viewer where viewer.id = p_profile_id
        and viewer.active and viewer.approval_status = 'approved'
        and viewer.training_group = any(m.target_groups)
    ))
  group by m.id;
$$;

create or replace function public.save_open_chat_engagement(p_message_ids uuid[], p_profile_id uuid, p_liked boolean)
returns table (message_id uuid, seen_count integer, like_count integer, seen boolean, liked boolean)
language plpgsql set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_profile_id is null or coalesce(cardinality(p_message_ids), 0) not between 1 and 40
    or (p_liked is not null and cardinality(p_message_ids) <> 1) then
    raise exception 'Invalid engagement request';
  end if;
  if not exists (
    select 1 from public.app_settings
    where setting_key = 'webapp' and setting_value #> '{openChat,enabled}' = 'true'::jsonb
  ) then
    return;
  end if;

  select array(select m.id from public.open_chat_messages m
    where m.id = any(p_message_ids) and m.sender_role = 'coach'
      and m.visibility = 'group' and m.deleted_at is null
      and (m.target_groups is null or exists (
        select 1 from public.profiles viewer where viewer.id = p_profile_id
          and viewer.active and viewer.approval_status = 'approved'
          and viewer.training_group = any(m.target_groups)
      ))
    order by m.id for share) into v_ids;

  insert into public.open_chat_engagement as e (message_id, profile_id, liked)
    select id, p_profile_id, coalesce(p_liked, false) from unnest(v_ids) as ids(id)
    on conflict on constraint open_chat_engagement_pkey do update set liked = excluded.liked
      where p_liked is not null and e.liked is distinct from excluded.liked;

  return query select * from public.open_chat_engagement_totals(v_ids, p_profile_id);
end;
$$;

revoke all on function public.open_chat_engagement_totals(uuid[], uuid),
  public.save_open_chat_engagement(uuid[], uuid, boolean) from public, anon, authenticated;
grant execute on function public.open_chat_engagement_totals(uuid[], uuid),
  public.save_open_chat_engagement(uuid[], uuid, boolean) to service_role;

create or replace function public.open_chat_coach_read_totals(p_message_ids uuid[])
returns table (message_id uuid, seen_count integer, recipient_count integer, like_count integer)
language sql stable set search_path = ''
as $$
  with recipients as (
    select id, training_group from public.profiles
    where active and approval_status = 'approved' and not is_test_profile
  )
  select m.id, count(r.id)::integer, (select count(*)::integer from recipients p
      where m.target_groups is null or p.training_group = any(m.target_groups)),
    count(*) filter (where e.liked and (m.target_groups is null or r.id is not null))::integer
  from public.open_chat_messages m
  left join public.open_chat_engagement e on e.message_id = m.id
  left join recipients r on r.id = e.profile_id
    and (m.target_groups is null or r.training_group = any(m.target_groups))
  where m.id = any(p_message_ids) and m.sender_role = 'coach'
    and m.visibility = 'group' and m.deleted_at is null
  group by m.id;
$$;

create or replace function public.open_chat_coach_read_details(p_message_id uuid)
returns table (seen_count integer, recipient_count integer, unseen jsonb)
language sql stable set search_path = ''
as $$
  select count(e.profile_id)::integer, count(p.id)::integer,
    coalesce(
      jsonb_agg(jsonb_build_object('id', p.id, 'displayName', p.display_name, 'emoji', p.emoji)
        order by lower(p.display_name), p.id)
        filter (where p.id is not null and e.profile_id is null),
      '[]'::jsonb
    )
  from public.open_chat_messages m
  left join public.profiles p on p.active and p.approval_status = 'approved' and not p.is_test_profile
    and (m.target_groups is null or p.training_group = any(m.target_groups))
  left join public.open_chat_engagement e on e.message_id = m.id and e.profile_id = p.id
  where m.id = p_message_id and m.sender_role = 'coach'
    and m.visibility = 'group' and m.deleted_at is null
  group by m.id;
$$;

revoke all on function public.open_chat_coach_read_totals(uuid[]),
  public.open_chat_coach_read_details(uuid) from public, anon, authenticated;
grant execute on function public.open_chat_coach_read_totals(uuid[]),
  public.open_chat_coach_read_details(uuid) to service_role;

commit;
