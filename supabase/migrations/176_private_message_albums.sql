-- Run after 175. Only coaches may send pictures to a single swimmer.
begin;
alter table public.private_messages
  add column if not exists image_count smallint not null default 0;
alter table public.private_messages drop constraint if exists private_message_image_count_check;
alter table public.private_messages add constraint private_message_image_count_check
  check (image_count = 0 or (sender_role = 'coach' and recipient_role = 'swimmer'
    and recipient_profile_id is not null and image_count between 1 and 24));

-- Private messages use staged publication even for a single image.
alter table public.coach_info_uploads drop constraint if exists coach_info_uploads_image_count_check;
alter table public.coach_info_uploads add constraint coach_info_uploads_image_count_check
  check (image_count between 4 and 24 or (owner_key like 'private:%' and image_count between 1 and 3));

create or replace function public.publish_private_message_album(
  p_id uuid, p_owner text, p_count integer, p_content text, p_recipient uuid, p_question uuid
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
    (id, sender_role, recipient_role, recipient_profile_id, reply_to_open_chat_id, content, image_count)
  select id, 'coach', 'swimmer', p_recipient, p_question, p_content, image_count from ready
  returning *;
$$;
revoke all on function public.publish_private_message_album(uuid,text,integer,text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.publish_private_message_album(uuid,text,integer,text,uuid,uuid) to service_role;

-- The existing cleanup job also handles cascaded deletes and interrupted storage cleanup.
create or replace function public.queue_deleted_private_album() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.coach_info_uploads(id, owner_key, image_count, expires_at)
    values (old.id, 'private:deleted', old.image_count, now());
  return old;
end;
$$;
drop trigger if exists private_album_cleanup on public.private_messages;
create trigger private_album_cleanup after delete on public.private_messages
  for each row when (old.image_count > 0) execute function public.queue_deleted_private_album();
commit;
