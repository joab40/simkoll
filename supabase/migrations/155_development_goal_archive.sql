begin;

alter table public.development_goals
  add column if not exists archived_at timestamptz;

-- Serialize a new reply with archiving so a stale form cannot change the archive.
create or replace function public.require_current_development_goal()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare archive_date timestamptz;
begin
  select archived_at into archive_date
    from public.development_goals where id = new.goal_id for share;
  if archive_date is not null then
    raise exception 'GOAL_ARCHIVED' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists goal_updates_require_current_goal on public.goal_updates;
create trigger goal_updates_require_current_goal
  before insert on public.goal_updates
  for each row execute function public.require_current_development_goal();

commit;
