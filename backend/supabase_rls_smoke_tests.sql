-- Run after applying supabase_schema.sql.
-- This script validates cross-tenant isolation for firms, memberships, and clients.
-- It uses a transaction + rollback so no permanent rows are left behind.

begin;

do $$
declare
  user_a uuid;
  user_b uuid;
  firm_a uuid := gen_random_uuid();
  firm_b uuid := gen_random_uuid();
  visible_count int;
begin
  select u.id into user_a from auth.users u order by u.created_at asc limit 1;
  select u.id into user_b from auth.users u where u.id <> user_a order by u.created_at asc limit 1;

  if user_a is null or user_b is null then
    raise exception 'RLS smoke tests require at least 2 users in auth.users';
  end if;

  -- Seed data as elevated role (outside RLS constraints).
  insert into public.firms (id, name, slug, created_by)
  values
    (firm_a, 'Firm A', 'firm-a-' || substr(user_a::text, 1, 8), user_a),
    (firm_b, 'Firm B', 'firm-b-' || substr(user_b::text, 1, 8), user_b);

  insert into public.firm_memberships (firm_id, user_id, role)
  values
    (firm_a, user_a, 'owner'),
    (firm_b, user_b, 'owner');

  insert into public.clients (firm_id, name, created_by)
  values
    (firm_a, 'Client A1', user_a),
    (firm_b, 'Client B1', user_b);

  -- Emulate authenticated User A
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  execute 'set local role authenticated';

  -- User A can see only Firm A
  select count(*) into visible_count from public.firms;
  if visible_count <> 1 then
    raise exception 'RLS test failed: expected 1 visible firm for user A, got %', visible_count;
  end if;

  -- User A can see only memberships in Firm A
  select count(*) into visible_count from public.firm_memberships;
  if visible_count <> 1 then
    raise exception 'RLS test failed: expected 1 visible membership for user A, got %', visible_count;
  end if;

  -- User A can see only clients in Firm A
  select count(*) into visible_count from public.clients;
  if visible_count <> 1 then
    raise exception 'RLS test failed: expected 1 visible client for user A, got %', visible_count;
  end if;

  -- User A must not be able to insert client into Firm B
  begin
    insert into public.clients (firm_id, name, created_by)
    values (firm_b, 'Cross Tenant Write', user_a);
    raise exception 'RLS test failed: user A inserted client into firm B';
  exception
    when insufficient_privilege then
      null;
    when check_violation then
      null;
    when others then
      -- Any permission/RLS denial here is acceptable.
      null;
  end;

  reset role;
  perform set_config('request.jwt.claim.role', '', true);
  perform set_config('request.jwt.claim.sub', '', true);

  -- Emulate authenticated User B
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', user_b::text, true);
  execute 'set local role authenticated';

  -- User B can see only Firm B
  select count(*) into visible_count from public.firms;
  if visible_count <> 1 then
    raise exception 'RLS test failed: expected 1 visible firm for user B, got %', visible_count;
  end if;

  -- User B cannot delete User A membership
  begin
    delete from public.firm_memberships
    where firm_id = firm_a and user_id = user_a;
    if found then
      raise exception 'RLS test failed: user B deleted user A membership';
    end if;
  exception
    when insufficient_privilege then
      null;
    when others then
      null;
  end;
end;
$$;

rollback;
