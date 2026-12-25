-- After 202. Only pseudonymous game keys and a single frozen PB clock.
begin;
alter table public.swim_legends_players
  add column if not exists duel_push boolean not null default false;

create table if not exists public.swim_legends_challenges (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.swim_legends_players(club_key) on delete cascade,
  recipient uuid not null references public.swim_legends_players(club_key) on delete cascade,
  club_group text not null,
  pool integer not null check (pool in (25,50)),
  distance integer not null check (distance between 25 and 1500 and distance % pool = 0),
  stroke text not null check (stroke in ('freestyle','backstroke','breaststroke','butterfly','medley')),
  clock jsonb not null check (jsonb_typeof(clock)='object' and octet_length(clock::text)<4096),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '168 hours',
  status text not null default 'pending' check (status in ('pending','finished','declined')),
  result integer check (result>0),
  finished_at timestamptz,
  seen boolean not null default false,
  check (sender<>recipient),
  check ((status='finished')=(result is not null) and (status='finished')=(finished_at is not null))
);
alter table public.swim_legends_challenges enable row level security;
revoke all on public.swim_legends_challenges from public, anon, authenticated;
grant select,insert,update,delete on public.swim_legends_challenges to service_role;
create index if not exists legends_challenges_received on public.swim_legends_challenges(recipient,created_at desc);
create index if not exists legends_challenges_sent on public.swim_legends_challenges(sender,created_at desc);
create index if not exists legends_challenges_expiry on public.swim_legends_challenges(expires_at) where status<>'finished';
create unique index if not exists legends_challenges_pair on public.swim_legends_challenges
  (least(sender,recipient),greatest(sender,recipient),pool,distance,stroke) where status='pending';

-- Serialize simultaneous submissions, including a reciprocal invitation.
create or replace function public.legends_check_challenge() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  perform club_key from public.swim_legends_players where club_key in (new.sender,new.recipient)
    and club_group=new.club_group and club_duels order by club_key for update;
  if (select count(*) from public.swim_legends_players where club_key in (new.sender,new.recipient)
    and club_group=new.club_group and club_duels)<>2 then
    raise sqlstate 'PT409' using message='unavailable';
  end if;
  delete from public.swim_legends_challenges where (status<>'finished' and expires_at<=now())
    or finished_at<now()-interval '30 days';
  if exists (select 1 from public.swim_legends_challenges where sender=new.sender and recipient=new.recipient
    and status='declined') or
    (select count(*) from public.swim_legends_challenges where sender=new.sender and recipient=new.recipient
      and created_at>now()-interval '24 hours')>=3 or
    (select count(*) from public.swim_legends_challenges where sender=new.sender and created_at>now()-interval '24 hours')>=12 then
    raise sqlstate 'PT429' using message='cooldown';
  end if;
  return new;
end $$;
drop trigger if exists legends_check_challenge on public.swim_legends_challenges;
create trigger legends_check_challenge before insert on public.swim_legends_challenges
  for each row execute function public.legends_check_challenge();

-- Joining another group or withdrawing sharing cannot revive old invitations.
-- Settle the verified time in the same transaction as the trial and its wallet.
create or replace function public.legends_update_challenges() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  attempt jsonb := old.trial_state->'active';
  finish jsonb := new.trial_state->'last';
begin
  if old.club_group is distinct from new.club_group or (old.club_duels and not new.club_duels) then
    new.duel_push := false;
    delete from public.swim_legends_challenges where sender=old.club_key or recipient=old.club_key;
  elsif new.club_duels and attempt ? 'challengeId' and not (new.trial_state ? 'active')
    and attempt->>'id'=finish->>'id' and finish->>'id'=finish#>>'{result,id}' then
    update public.swim_legends_challenges set status='finished', result=(finish#>>'{result,total}')::integer,
      finished_at=now(), seen=false
    where id=(attempt->>'challengeId')::uuid and recipient=new.club_key and club_group=new.club_group
      and status='pending' and expires_at>now() and pool=(attempt->>'pool')::integer
      and distance=(attempt#>>'{event,distance}')::integer and stroke=attempt#>>'{event,stroke}';
  end if;
  return new;
end $$;
drop trigger if exists legends_update_challenges on public.swim_legends_players;
create trigger legends_update_challenges before update of trial_state,club_group,club_duels on public.swim_legends_players
  for each row execute function public.legends_update_challenges();
revoke all on function public.legends_update_challenges(), public.legends_check_challenge() from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
