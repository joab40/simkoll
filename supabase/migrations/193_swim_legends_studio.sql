-- Shared coach drafts and immutable snapshots for Swim Legends replays.
begin;
create table if not exists public.swim_legends_studio (
  kind text not null check (kind in ('technique','shop')),
  revision integer not null check (revision > 0),
  published boolean not null,
  coach_id text not null,
  author text not null,
  payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<16384),
  created_at timestamptz not null default now(),
  primary key (kind,revision)
);
alter table public.swim_legends_studio enable row level security;
revoke all on public.swim_legends_studio from public, anon, authenticated, service_role;
grant select,insert on public.swim_legends_studio to service_role;

-- The revision and the game-visible settings commit atomically.
create or replace function public.publish_swim_legends_studio() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.app_settings as current_settings(setting_key,setting_value,updated_at)
  values ('swim_legends_'||new.kind,jsonb_build_object('revision',new.revision,'value',new.payload),now())
  on conflict (setting_key) do update set setting_value=excluded.setting_value,updated_at=now()
    where coalesce((current_settings.setting_value->>'revision')::integer,0)<new.revision;
  return new;
end;
$$;
revoke all on function public.publish_swim_legends_studio() from public,anon,authenticated;
drop trigger if exists swim_legends_studio_publish on public.swim_legends_studio;
create trigger swim_legends_studio_publish after insert on public.swim_legends_studio
  for each row when (new.published) execute function public.publish_swim_legends_studio();
notify pgrst, 'reload schema';
commit;
