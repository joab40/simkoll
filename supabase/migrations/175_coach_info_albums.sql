-- Apply after 173. The old inline CHECK has an automatically generated name.
begin;
do $$
declare previous name;
begin
  for previous in
    select c.conname from pg_constraint c
    where c.conrelid = 'public.open_chat_messages'::regclass and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%image_count%'
      and pg_get_constraintdef(c.oid) like '%sender_role%'
  loop
    execute format('alter table public.open_chat_messages drop constraint %I', previous);
  end loop;
end $$;

alter table public.open_chat_messages add constraint open_chat_image_count_check
  check (image_count = 0 or (sender_role = 'coach' and visibility = 'group' and image_count between 1 and 24));

-- Uploads have no message, recipients or notification until the entire album is ready.
create table if not exists public.coach_info_uploads (
  id uuid primary key default gen_random_uuid(),
  owner_key text not null,
  image_count smallint not null check (image_count between 4 and 24),
  uploaded smallint not null default 0 check (uploaded between 0 and image_count),
  expires_at timestamptz not null default now() + interval '1 hour'
);
create index if not exists coach_info_uploads_expiry on public.coach_info_uploads(expires_at);
alter table public.coach_info_uploads enable row level security;
revoke all on public.coach_info_uploads from public, anon, authenticated;
grant select, insert, update, delete on public.coach_info_uploads to service_role;

-- Only one request can consume a complete upload. A rejected message rolls back the delete.
create or replace function public.publish_coach_info_album(
  p_id uuid, p_owner text, p_count integer, p_content text, p_groups text[]
) returns setof public.open_chat_messages
language sql set search_path = '' as $$
  with ready as (
    delete from public.coach_info_uploads
    where id = p_id and owner_key = p_owner and uploaded = image_count
      and image_count = p_count and expires_at > now()
    returning id, image_count
  )
  insert into public.open_chat_messages (id, sender_role, visibility, content, target_groups, image_count)
  select id, 'coach', 'group', p_content, p_groups, image_count from ready
  returning *;
$$;
revoke all on function public.publish_coach_info_album(uuid,text,integer,text,text[]) from public, anon, authenticated;
grant execute on function public.publish_coach_info_album(uuid,text,integer,text,text[]) to service_role;
commit;
