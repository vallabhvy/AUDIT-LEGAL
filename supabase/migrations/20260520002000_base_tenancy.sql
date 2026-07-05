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
create or replace function public.create_firm_with_owner(p_firm_name text, p_slug text default null)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_firm_name text := nullif(trim(p_firm_name), '');
  v_slug text := nullif(trim(p_slug), '');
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

  insert into public.firms (name, slug, created_by)
  values (v_firm_name, v_slug, v_user_id)
  returning id into v_firm_id;

  insert into public.firm_memberships (firm_id, user_id, role)
  values (v_firm_id, v_user_id, 'owner');

  return v_firm_id;
end;
$$;

revoke all on function public.create_firm_with_owner(text, text) from public;
grant execute on function public.create_firm_with_owner(text, text) to authenticated;
alter function public.create_firm_with_owner(text, text) owner to postgres;

-- =========================
-- 8) AUTO-CREATE PROFILE ON SIGNUP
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
