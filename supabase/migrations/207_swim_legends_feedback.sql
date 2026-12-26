-- Swim Legends beta reports are separate from the poll and the public club feed.
create table if not exists public.swim_legends_feedback (
  id bigint generated always as identity primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  request_id uuid not null,
  kind text not null check (kind in ('feedback','idea','bug')),
  area text not null check (area in (
    'entry','home','studio','world','center','gym','special','academy','trial',
    'racing','relay','tour','records','club','shop','progress','energy','other'
  )),
  message text not null check (length(message) between 1 and 1000 and message ~ '[^[:space:]]'),
  blocking boolean not null default false check (not blocking or kind = 'bug'),
  status text not null default 'new' check (status in ('new','progress','done')),
  created_at timestamptz not null default now(),
  unique (profile_id, request_id)
);

alter table public.swim_legends_feedback enable row level security;
revoke all on table public.swim_legends_feedback from public, anon, authenticated;
revoke all on sequence public.swim_legends_feedback_id_seq from public, anon, authenticated;
grant select, insert, update (status) on public.swim_legends_feedback to service_role;
grant usage on sequence public.swim_legends_feedback_id_seq to service_role;
create index if not exists swim_legends_feedback_status_id on public.swim_legends_feedback (status, id desc);
