-- NULL = unanswered, {} = explicitly no pain, otherwise one score per region.
begin;
create or replace function public.valid_checkin_pain(payload jsonb)
returns boolean language sql immutable strict set search_path = pg_catalog as $$
  select case when jsonb_typeof(payload) <> 'object' then false else not exists (
    select from jsonb_each(payload) as item
    where item.key !~ '^(front-(head|neck|chest|belly)|back-(head|neck|upper|lower)|(front|back)-(left|right)-(shoulder|arm|elbow|forearm|wrist|hand|hip|thigh|knee|ankle|foot)|front-(left|right)-(groin|shin)|back-(left|right)-(glute|calf|blade|heel))$'
       or jsonb_typeof(item.value) <> 'number'
       or item.value::text !~ '^([1-9]|10)$'
  ) end
$$;
alter table public.responses add column if not exists pain jsonb;
alter table public.responses drop constraint if exists responses_valid_pain;
alter table public.responses add constraint responses_valid_pain check (
  pain is null or (profile_id is not null and day_type in ('before','after')
    and competition is not true and public.valid_checkin_pain(pain))
);

-- Also clear sensitive details if profile deletion anonymises a response.
create or replace function public.clear_checkin_pain()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  new.pain := null;
  return new;
end;
$$;
drop trigger if exists clear_checkin_pain on public.responses;
create trigger clear_checkin_pain before update of profile_id on public.responses
  for each row when (old.profile_id is distinct from new.profile_id)
  execute function public.clear_checkin_pain();
commit;
