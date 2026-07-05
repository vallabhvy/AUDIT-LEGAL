create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'employee')),
  token text not null unique,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references auth.users(id) on delete set null,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now()
);

create index if not exists idx_invites_firm_id on public.invites(firm_id);
create index if not exists idx_invites_email on public.invites(email);
create index if not exists idx_invites_status on public.invites(status);
create index if not exists idx_invites_expires_at on public.invites(expires_at);

alter table public.invites enable row level security;

create or replace function public.create_invite(
  p_firm_id uuid,
  p_email text,
  p_role text default 'employee',
  p_expires_hours int default 168
)
returns table(invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role text := coalesce(nullif(trim(p_role), ''), 'employee');
  v_token text;
  v_existing_id uuid;
  v_existing_token text;
  v_existing_exp timestamptz;
begin
  if auth.role() <> 'authenticated' or v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if not public.is_firm_admin(p_firm_id) then
    raise exception 'Only firm admins can create invites';
  end if;

  if v_email = '' then
    raise exception 'Invite email is required';
  end if;

  if v_role not in ('admin', 'employee') then
    raise exception 'Invite role must be admin or employee';
  end if;

  select i.id, i.token, i.expires_at
    into v_existing_id, v_existing_token, v_existing_exp
  from public.invites i
  where i.firm_id = p_firm_id
    and lower(i.email) = v_email
    and i.status = 'pending'
    and i.expires_at > now()
  order by i.created_at desc
  limit 1;

  if v_existing_id is not null then
    return query
    select v_existing_id, v_existing_token, v_existing_exp;
    return;
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');

  return query
  insert into public.invites (firm_id, email, role, token, invited_by, expires_at)
  values (
    p_firm_id,
    v_email,
    v_role,
    v_token,
    v_user_id,
    now() + make_interval(hours => greatest(coalesce(p_expires_hours, 168), 1))
  )
  returning id, token, expires_at;
end;
$$;

revoke all on function public.create_invite(uuid, text, text, int) from public;
grant execute on function public.create_invite(uuid, text, text, int) to authenticated;
alter function public.create_invite(uuid, text, text, int) owner to postgres;

create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_user_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_invite public.invites%rowtype;
begin
  if auth.role() <> 'authenticated' or v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_token is null or trim(p_token) = '' then
    raise exception 'Invite token is required';
  end if;

  if v_user_email = '' then
    raise exception 'Authenticated user email is not available';
  end if;

  select *
    into v_invite
  from public.invites i
  where i.token = trim(p_token)
    and i.status = 'pending'
    and i.expires_at > now()
  limit 1;

  if v_invite.id is null then
    raise exception 'Invite is invalid, expired, or already used';
  end if;

  if lower(v_invite.email) <> v_user_email then
    raise exception 'Invite email does not match your account email';
  end if;

  insert into public.firm_memberships (firm_id, user_id, role)
  values (v_invite.firm_id, v_user_id, v_invite.role)
  on conflict (firm_id, user_id) do update
  set role = excluded.role;

  update public.invites
  set status = 'accepted',
      accepted_by = v_user_id,
      accepted_at = now()
  where id = v_invite.id;

  return v_invite.firm_id;
end;
$$;

revoke all on function public.accept_invite(text) from public;
grant execute on function public.accept_invite(text) to authenticated;
alter function public.accept_invite(text) owner to postgres;

drop policy if exists "Firm admins can view invites" on public.invites;
create policy "Firm admins can view invites"
on public.invites
for select
to authenticated
using (public.is_firm_admin(firm_id));

drop policy if exists "Firm admins can create invites" on public.invites;
create policy "Firm admins can create invites"
on public.invites
for insert
to authenticated
with check (
  public.is_firm_admin(firm_id)
  and invited_by = auth.uid()
);

drop policy if exists "Firm admins can update invites" on public.invites;
create policy "Firm admins can update invites"
on public.invites
for update
to authenticated
using (public.is_firm_admin(firm_id))
with check (public.is_firm_admin(firm_id));

drop policy if exists "Firm admins can delete invites" on public.invites;
create policy "Firm admins can delete invites"
on public.invites
for delete
to authenticated
using (public.is_firm_admin(firm_id));
