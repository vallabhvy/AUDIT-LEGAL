-- =====================================================================
-- Security hardening migration
--
-- Closes findings from Supabase advisors:
--   1. Drops orphan duplicate `create_firm_with_owner(text, text)`.
--   2. Revokes EXECUTE from public / anon (and trigger functions from
--      authenticated too) so only the right roles can call the RPCs.
--   3. Rewrites RLS policies to call `(select auth.uid())` once per query
--      instead of per row, fixing `auth_rls_initplan` perf warnings.
--   4. Adds covering indexes on every foreign-key column flagged by the
--      `unindexed_foreign_keys` advisor.
--
-- Helper functions `is_firm_member` / `is_firm_admin` remain callable by
-- `authenticated` because they are referenced from RLS policies; that is
-- a deliberate accepted trade-off and the lint warning for them is
-- acknowledged.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Drop orphan duplicate function
-- ---------------------------------------------------------------------
drop function if exists public.create_firm_with_owner(text, text);

-- ---------------------------------------------------------------------
-- 2. Tighten EXECUTE grants on functions
-- ---------------------------------------------------------------------

-- Trigger / event-trigger functions: nobody should call via RPC.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- RLS helper functions: only authenticated (used inside RLS policies).
revoke execute on function public.is_firm_member(uuid) from public, anon;
revoke execute on function public.is_firm_admin(uuid) from public, anon;
grant execute on function public.is_firm_member(uuid) to authenticated;
grant execute on function public.is_firm_admin(uuid) to authenticated;

-- User-facing RPCs: only authenticated callers.
revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.create_firm_with_owner(text, text, text) from public, anon;
revoke execute on function public.create_invite(uuid, text, text, integer) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.create_firm_with_owner(text, text, text) to authenticated;
grant execute on function public.create_invite(uuid, text, text, integer) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Rewrite RLS policies to wrap auth.uid() in (select ...)
-- ---------------------------------------------------------------------

-- profiles
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- firms
drop policy if exists "Authenticated users can create firms" on public.firms;
create policy "Authenticated users can create firms"
  on public.firms for insert to authenticated
  with check ((select auth.uid()) = created_by);

-- firm_memberships
drop policy if exists "Users can delete own membership or admins can remove" on public.firm_memberships;
create policy "Users can delete own membership or admins can remove"
  on public.firm_memberships for delete to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_firm_admin(firm_id)
  );

-- clients
drop policy if exists "Firm admins can create clients" on public.clients;
create policy "Firm admins can create clients"
  on public.clients for insert to authenticated
  with check (
    public.is_firm_admin(firm_id)
    and (select auth.uid()) = created_by
  );

-- documents
drop policy if exists "Firm admins can insert documents" on public.documents;
create policy "Firm admins can insert documents"
  on public.documents for insert to authenticated
  with check (
    public.is_firm_admin(firm_id)
    and (select auth.uid()) = uploaded_by
  );

-- notices
drop policy if exists "Firm admins can insert notices" on public.notices;
create policy "Firm admins can insert notices"
  on public.notices for insert to authenticated
  with check (
    public.is_firm_admin(firm_id)
    and (select auth.uid()) = created_by
  );

-- compliance_jobs
drop policy if exists "Admins can create jobs" on public.compliance_jobs;
create policy "Admins can create jobs"
  on public.compliance_jobs for insert to authenticated
  with check (
    public.is_firm_admin(firm_id)
    and (select auth.uid()) = created_by
  );

drop policy if exists "Admins and assignees can update jobs" on public.compliance_jobs;
create policy "Admins and assignees can update jobs"
  on public.compliance_jobs for update to authenticated
  using (
    public.is_firm_admin(firm_id)
    or assigned_to = (select auth.uid())
  )
  with check (
    public.is_firm_admin(firm_id)
    or assigned_to = (select auth.uid())
  );

-- invites
drop policy if exists "Firm admins can create invites" on public.invites;
create policy "Firm admins can create invites"
  on public.invites for insert to authenticated
  with check (
    public.is_firm_admin(firm_id)
    and invited_by = (select auth.uid())
  );

-- ---------------------------------------------------------------------
-- 4. Add missing indexes on foreign-key columns
-- ---------------------------------------------------------------------
create index if not exists idx_clients_created_by                on public.clients(created_by);
create index if not exists idx_compliance_jobs_created_by        on public.compliance_jobs(created_by);
create index if not exists idx_compliance_jobs_notice_id         on public.compliance_jobs(notice_id);
create index if not exists idx_documents_uploaded_by             on public.documents(uploaded_by);
create index if not exists idx_invites_accepted_by               on public.invites(accepted_by);
create index if not exists idx_invites_invited_by                on public.invites(invited_by);
create index if not exists idx_notices_created_by                on public.notices(created_by);
create index if not exists idx_notices_source_document_id        on public.notices(source_document_id);
