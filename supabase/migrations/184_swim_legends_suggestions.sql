-- Feedback is optional and belongs to the existing vote. Changing the vote keeps the text.
alter table public.swim_legends_votes
  add column if not exists suggestion text check (char_length(suggestion) between 1 and 300);

create or replace function public.suggest_swim_legends(p_profile_id uuid, p_revision integer, p_suggestion text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.swim_legends_preview where id=1 and published and revision=p_revision for share;
  if not found then return false; end if;
  update public.swim_legends_votes
    set suggestion=nullif(btrim(p_suggestion), ''), updated_at=now()
    where profile_id=p_profile_id;
  return found;
end;
$$;
revoke all on function public.suggest_swim_legends(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.suggest_swim_legends(uuid, integer, text) to service_role;
