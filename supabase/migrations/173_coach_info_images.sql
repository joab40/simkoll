begin;

-- Paths are derived on the server from the message UUID and a zero-based index.
alter table public.open_chat_messages add column if not exists image_count smallint not null default 0
  check (image_count = 0 or (sender_role = 'coach' and visibility = 'group' and image_count between 1 and 3));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('coach-info-images', 'coach-info-images', false, 900000, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

commit;
