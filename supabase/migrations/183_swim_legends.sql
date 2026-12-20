-- One club-wide interest poll. Editing the teaser or pausing it preserves votes.
create table if not exists public.swim_legends_preview (
  id integer primary key check (id = 1),
  revision integer not null default 1,
  published boolean not null default false,
  description text not null default '' check (char_length(description) <= 180),
  group_ids text[] not null default '{}',
  images jsonb not null default '[]' check (
    jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 3 and octet_length(images::text) < 1900000
  ),
  image_count integer generated always as (jsonb_array_length(images)) stored,
  updated_at timestamptz not null default now()
);
insert into public.swim_legends_preview (id) values (1) on conflict do nothing;

create table if not exists public.swim_legends_votes (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  choice text not null check (choice in ('yes','maybe','no')),
  updated_at timestamptz not null default now()
);
alter table public.swim_legends_preview enable row level security;
alter table public.swim_legends_votes enable row level security;
revoke all on public.swim_legends_preview, public.swim_legends_votes from public, anon, authenticated;
grant select, update on public.swim_legends_preview to service_role;
grant select, insert, update, delete on public.swim_legends_votes to service_role;

-- Serialize against edits, so a stale browser cannot vote on a hidden version.
create or replace function public.vote_swim_legends(p_profile_id uuid, p_revision integer, p_choice text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.swim_legends_preview where id=1 and published and revision=p_revision for share;
  if not found then return false; end if;
  insert into public.swim_legends_votes (profile_id, choice) values (p_profile_id, p_choice)
  on conflict (profile_id) do update set choice=excluded.choice, updated_at=now();
  return true;
end;
$$;
revoke all on function public.vote_swim_legends(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.vote_swim_legends(uuid, integer, text) to service_role;

create or replace view public.swim_legends_results with (security_invoker = true) as
select choice, count(*) as votes from public.swim_legends_votes group by choice;
revoke all on public.swim_legends_results from public, anon, authenticated;
grant select on public.swim_legends_results to service_role;
