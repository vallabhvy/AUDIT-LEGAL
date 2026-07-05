alter table public.firms
add column if not exists workspace_type text not null default 'team'
check (workspace_type in ('solo', 'team'));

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
