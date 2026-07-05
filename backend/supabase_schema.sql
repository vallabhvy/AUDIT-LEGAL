-- Optional: for uuid generation if needed
create extension if not exists pgcrypto;

-- =========================
-- 1) PROFILES
-- =========================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  created_at timestamptz not null default now()
);

-- =========================
-- 2) FIRMS
-- =========================
create table if not exists public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  workspace_type text not null default 'team' check (workspace_type in ('solo', 'team')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_firms_created_by on public.firms(created_by);

-- =========================
-- 3) FIRM MEMBERSHIPS
-- =========================
create table if not exists public.firm_memberships (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'employee')),
  created_at timestamptz not null default now(),
  unique (firm_id, user_id)
);
create index if not exists idx_firm_memberships_firm_id on public.firm_memberships(firm_id);
create index if not exists idx_firm_memberships_user_id on public.firm_memberships(user_id);

-- =========================
-- 4) OPTIONAL CLIENTS TABLE
-- =========================
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  name text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_clients_firm_id on public.clients(firm_id);

-- =========================
-- 5) INVITES TABLE
-- =========================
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

-- =========================
-- 5) HELPER FUNCTION:
-- checks whether current user belongs to a firm
-- =========================
create or replace function public.is_firm_member(check_firm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.firm_memberships fm
    where fm.firm_id = check_firm_id
      and fm.user_id = auth.uid()
  );
$$;

-- =========================
-- 6) HELPER FUNCTION:
-- checks whether current user is owner/admin of a firm
-- =========================
create or replace function public.is_firm_admin(check_firm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.firm_memberships fm
    where fm.firm_id = check_firm_id
      and fm.user_id = auth.uid()
      and fm.role in ('owner', 'admin')
  );
$$;

-- =========================
-- 7) ATOMIC ONBOARDING FUNCTION:
-- create firm + owner membership in one secured call
-- =========================
create or replace function public.create_firm_with_owner(
  p_firm_name text,
  p_slug text default null,
  p_workspace_type text default 'team'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_firm_name text := nullif(trim(p_firm_name), '');
  v_slug text := nullif(trim(p_slug), '');
  v_workspace_type text := coalesce(nullif(trim(p_workspace_type), ''), 'team');
  v_firm_id uuid;
begin
  if auth.role() <> 'authenticated' then
    raise exception 'Only authenticated users can run onboarding';
  end if;

  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if v_firm_name is null then
    raise exception 'Firm name is required';
  end if;

  if v_workspace_type not in ('solo', 'team') then
    raise exception 'workspace_type must be solo or team';
  end if;

  if v_slug is not null then
    select f.id
      into v_firm_id
      from public.firms f
      where f.slug = v_slug
      limit 1;

    if v_firm_id is not null then
      if exists (
        select 1
        from public.firms f
        where f.id = v_firm_id
          and f.created_by <> v_user_id
      ) then
        raise exception 'Firm slug is already in use';
      end if;

      insert into public.firm_memberships (firm_id, user_id, role)
      values (v_firm_id, v_user_id, 'owner')
      on conflict (firm_id, user_id) do update
      set role = 'owner';

      return v_firm_id;
    end if;
  end if;

  insert into public.firms (name, slug, workspace_type, created_by)
  values (v_firm_name, v_slug, v_workspace_type, v_user_id)
  returning id into v_firm_id;

  insert into public.firm_memberships (firm_id, user_id, role)
  values (v_firm_id, v_user_id, 'owner');

  return v_firm_id;
end;
$$;

revoke all on function public.create_firm_with_owner(text, text, text) from public;
grant execute on function public.create_firm_with_owner(text, text, text) to authenticated;
alter function public.create_firm_with_owner(text, text, text) owner to postgres;

-- =========================
-- 8) CREATE INVITE RPC
-- =========================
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

-- =========================
-- 9) ACCEPT INVITE RPC
-- =========================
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

-- =========================
-- 10) AUTO-CREATE PROFILE ON SIGNUP
-- =========================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.email
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- =========================
-- 9) ENABLE RLS
-- =========================
alter table public.profiles enable row level security;
alter table public.firms enable row level security;
alter table public.firm_memberships enable row level security;
alter table public.clients enable row level security;
alter table public.invites enable row level security;

-- =========================
-- 10) PROFILES POLICIES
-- =========================
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- =========================
-- 11) FIRMS POLICIES
-- =========================
drop policy if exists "Members can view their firms" on public.firms;
create policy "Members can view their firms"
on public.firms
for select
to authenticated
using (public.is_firm_member(id));

drop policy if exists "Authenticated users can create firms" on public.firms;
create policy "Authenticated users can create firms"
on public.firms
for insert
to authenticated
with check (auth.uid() = created_by);

drop policy if exists "Firm admins can update firms" on public.firms;
create policy "Firm admins can update firms"
on public.firms
for update
to authenticated
using (public.is_firm_admin(id))
with check (public.is_firm_admin(id));

-- =========================
-- 12) MEMBERSHIP POLICIES
-- =========================
drop policy if exists "Users can view memberships of their firms" on public.firm_memberships;
create policy "Users can view memberships of their firms"
on public.firm_memberships
for select
to authenticated
using (public.is_firm_member(firm_id));

drop policy if exists "Firm admins can insert memberships" on public.firm_memberships;
create policy "Firm admins can insert memberships"
on public.firm_memberships
for insert
to authenticated
with check (public.is_firm_admin(firm_id));

drop policy if exists "Firm admins can update memberships" on public.firm_memberships;
create policy "Firm admins can update memberships"
on public.firm_memberships
for update
to authenticated
using (public.is_firm_admin(firm_id))
with check (public.is_firm_admin(firm_id));

drop policy if exists "Users can delete own membership or admins can remove" on public.firm_memberships;
create policy "Users can delete own membership or admins can remove"
on public.firm_memberships
for delete
to authenticated
using (
  user_id = auth.uid()
  or public.is_firm_admin(firm_id)
);

-- =========================
-- 13) CLIENTS POLICIES
-- =========================
drop policy if exists "Firm members can view clients" on public.clients;
create policy "Firm members can view clients"
on public.clients
for select
to authenticated
using (public.is_firm_member(firm_id));

drop policy if exists "Firm admins can create clients" on public.clients;
create policy "Firm admins can create clients"
on public.clients
for insert
to authenticated
with check (
  public.is_firm_admin(firm_id)
  and auth.uid() = created_by
);

drop policy if exists "Firm admins can update clients" on public.clients;
create policy "Firm admins can update clients"
on public.clients
for update
to authenticated
using (public.is_firm_admin(firm_id))
with check (public.is_firm_admin(firm_id));

drop policy if exists "Firm admins can delete clients" on public.clients;
create policy "Firm admins can delete clients"
on public.clients
for delete
to authenticated
using (public.is_firm_admin(firm_id));

-- =========================
-- 14) INVITES POLICIES
-- =========================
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
