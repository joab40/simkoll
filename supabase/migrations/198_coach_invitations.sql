-- Accounts remain locked until the invitee sets their own password and accepts the terms.
begin;
-- Only the server handles authentication and credential fields.
alter table public.coach_accounts enable row level security;
revoke all on public.coach_accounts from public, anon, authenticated;
grant select,insert,update,delete on public.coach_accounts to service_role;
alter table public.coach_accounts
  add column if not exists invite_hash text,
  add column if not exists invite_until timestamptz,
  add column if not exists invite_mode text;
alter table public.coach_accounts
  drop constraint if exists coach_accounts_status_check,
  drop constraint if exists coach_accounts_invitation_check;
alter table public.coach_accounts
  add constraint coach_accounts_status_check check (status in ('pending','invited','active','suspended')),
  add constraint coach_accounts_invitation_check check (
    (status = 'invited' and invite_mode is not null and invite_mode in ('email','temporary')
      and invite_hash is not null and invite_hash ~ '^[0-9a-f]{64}$' and invite_until is not null
      and approved_at is null and terms_accepted_at is null and role in ('coach','head_coach'))
    or (status <> 'invited' and invite_mode is null and invite_hash is null and invite_until is null)
  );
create unique index if not exists coach_accounts_invite_hash on public.coach_accounts(invite_hash) where invite_hash is not null;

-- Consume by digest in one conditional UPDATE. Reissuing or withdrawing an
-- invitation invalidates a concurrent activation, including temporary passwords.
create or replace function public.coach_activate_invite(
  p_digest text, p_mode text, p_hash text, p_salt text, p_terms text
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare activated uuid;
begin
  if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_mode not in ('email','temporary')
    or p_hash is null or p_hash !~ '^[0-9a-f]{128}$' or p_salt is null or p_salt !~ '^[0-9a-f]{32}$'
    or nullif(btrim(p_terms),'') is null then return null; end if;
  update public.coach_accounts
  set status='active', approved_at=now(), terms_accepted_at=now(), terms_version=p_terms,
      password_hash=p_hash, password_salt=p_salt, session_version=session_version+1,
      invite_hash=null, invite_mode=null, invite_until=null
  where status='invited' and invite_hash=p_digest and invite_mode=p_mode and invite_until>now()
  returning id into activated;
  return activated;
end $$;
revoke all on function public.coach_activate_invite(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.coach_activate_invite(text,text,text,text,text) to service_role;
notify pgrst, 'reload schema';
commit;
