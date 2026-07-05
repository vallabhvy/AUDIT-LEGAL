-- =====================================================================
-- Fix: `function gen_random_bytes(integer) does not exist`
--
-- pgcrypto lives in the `extensions` schema on Supabase, but
-- `create_invite` has `search_path = public, pg_temp` (locked down for
-- SECURITY DEFINER safety). The unqualified `gen_random_bytes(...)`
-- call cannot be resolved.
--
-- Fix: schema-qualify the call as `extensions.gen_random_bytes(...)`
-- rather than widening the search_path, which keeps the function safe
-- against shadow-function attacks.
--
-- The live function's OUT shape is preserved
-- `(invite_id uuid, token text, expires_at timestamptz)` so we can use
-- `create or replace function` instead of dropping it (which would
-- require re-attaching grants and dependencies).
-- =====================================================================

create or replace function public.create_invite(
  p_firm_id uuid,
  p_email text,
  p_role text default 'employee',
  p_expires_hours integer default 168
)
returns table (invite_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_role text := coalesce(p_role, 'employee');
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
    invite_id := v_existing_id;
    token := v_existing_token;
    expires_at := v_existing_exp;
    return next;
    return;
  end if;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');

  insert into public.invites (firm_id, email, role, token, invited_by, expires_at)
  values (
    p_firm_id,
    v_email,
    v_role,
    v_token,
    v_user_id,
    now() + make_interval(hours => greatest(coalesce(p_expires_hours, 168), 1))
  )
  returning id, public.invites.token, public.invites.expires_at
  into invite_id, token, expires_at;

  return next;
end;
$$;

-- Re-apply tightened grants from the security-hardening migration so the
-- recreated function does not silently inherit defaults.
revoke execute on function public.create_invite(uuid, text, text, integer) from public, anon;
grant execute on function public.create_invite(uuid, text, text, integer) to authenticated;
