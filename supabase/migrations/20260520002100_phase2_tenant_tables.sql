-- Phase 2 schema: tenant-scoped operational tables.
-- Apply after base tenancy migration.

-- =========================
-- 1) DOCUMENTS
-- =========================
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  file_name text not null,
  storage_path text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_documents_firm_id on public.documents(firm_id);
create index if not exists idx_documents_client_id on public.documents(client_id);
create index if not exists idx_documents_created_at on public.documents(created_at desc);

-- =========================
-- 2) NOTICES
-- =========================
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  source_document_id uuid references public.documents(id) on delete set null,
  notice_type text,
  section_number text,
  tax_period text,
  amount_demanded numeric(14,2),
  status text not null default 'open' check (status in ('open', 'in_review', 'replied', 'closed')),
  due_date date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_notices_firm_id on public.notices(firm_id);
create index if not exists idx_notices_client_id on public.notices(client_id);
create index if not exists idx_notices_status on public.notices(status);
create index if not exists idx_notices_due_date on public.notices(due_date);

-- =========================
-- 3) COMPLIANCE JOBS (task/workflow)
-- =========================
create table if not exists public.compliance_jobs (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  notice_id uuid references public.notices(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'blocked', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_compliance_jobs_firm_id on public.compliance_jobs(firm_id);
create index if not exists idx_compliance_jobs_client_id on public.compliance_jobs(client_id);
create index if not exists idx_compliance_jobs_status on public.compliance_jobs(status);
create index if not exists idx_compliance_jobs_assigned_to on public.compliance_jobs(assigned_to);
create index if not exists idx_compliance_jobs_due_date on public.compliance_jobs(due_date);

-- =========================
-- 4) RLS ENABLEMENT
-- =========================
alter table public.documents enable row level security;
alter table public.notices enable row level security;
alter table public.compliance_jobs enable row level security;

-- =========================
-- 5) DOCUMENTS POLICIES
-- =========================
drop policy if exists "Firm members can view documents" on public.documents;
create policy "Firm members can view documents"
on public.documents
for select
to authenticated
using (public.is_firm_member(firm_id));

drop policy if exists "Firm admins can insert documents" on public.documents;
create policy "Firm admins can insert documents"
on public.documents
for insert
to authenticated
with check (
  public.is_firm_admin(firm_id)
  and auth.uid() = uploaded_by
);

drop policy if exists "Firm admins can update documents" on public.documents;
create policy "Firm admins can update documents"
on public.documents
for update
to authenticated
using (public.is_firm_admin(firm_id))
with check (public.is_firm_admin(firm_id));

drop policy if exists "Firm admins can delete documents" on public.documents;
create policy "Firm admins can delete documents"
on public.documents
for delete
to authenticated
using (public.is_firm_admin(firm_id));

-- =========================
-- 6) NOTICES POLICIES
-- =========================
drop policy if exists "Firm members can view notices" on public.notices;
create policy "Firm members can view notices"
on public.notices
for select
to authenticated
using (public.is_firm_member(firm_id));

drop policy if exists "Firm admins can insert notices" on public.notices;
create policy "Firm admins can insert notices"
on public.notices
for insert
to authenticated
with check (
  public.is_firm_admin(firm_id)
  and auth.uid() = created_by
);

drop policy if exists "Firm admins can update notices" on public.notices;
create policy "Firm admins can update notices"
on public.notices
for update
to authenticated
using (public.is_firm_admin(firm_id))
with check (public.is_firm_admin(firm_id));

drop policy if exists "Firm admins can delete notices" on public.notices;
create policy "Firm admins can delete notices"
on public.notices
for delete
to authenticated
using (public.is_firm_admin(firm_id));

-- =========================
-- 7) COMPLIANCE JOBS POLICIES
-- =========================
drop policy if exists "Firm members can view jobs" on public.compliance_jobs;
create policy "Firm members can view jobs"
on public.compliance_jobs
for select
to authenticated
using (public.is_firm_member(firm_id));

drop policy if exists "Admins can create jobs" on public.compliance_jobs;
create policy "Admins can create jobs"
on public.compliance_jobs
for insert
to authenticated
with check (
  public.is_firm_admin(firm_id)
  and auth.uid() = created_by
);

drop policy if exists "Admins and assignees can update jobs" on public.compliance_jobs;
create policy "Admins and assignees can update jobs"
on public.compliance_jobs
for update
to authenticated
using (
  public.is_firm_admin(firm_id)
  or assigned_to = auth.uid()
)
with check (
  public.is_firm_admin(firm_id)
  or assigned_to = auth.uid()
);

drop policy if exists "Admins can delete jobs" on public.compliance_jobs;
create policy "Admins can delete jobs"
on public.compliance_jobs
for delete
to authenticated
using (public.is_firm_admin(firm_id));
