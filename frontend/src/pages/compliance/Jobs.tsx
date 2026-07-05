import { useEffect, useState } from 'react'
import { useWorkspace } from '../../context/WorkspaceContext'
import { supabase } from '../../lib/supabase'

type JobRow = {
  id: string
  title: string
  status: string
  priority: string
  due_date: string | null
}

const STATUS_BADGE: Record<string, string> = {
  open: 'border-blue-500/30 bg-blue-500/10 text-blue-300',
  in_progress: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  done: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  blocked: 'border-red-500/30 bg-red-500/10 text-red-300',
}

function statusClass(status: string) {
  return (
    STATUS_BADGE[status] ?? 'border-slate-500/30 bg-slate-500/10 text-slate-300'
  )
}

export default function CompianceJobs() {
  const { activeMembership, isAdmin } = useWorkspace()
  const activeFirm = activeMembership?.firm ?? null
  const [jobs, setJobs] = useState<JobRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!activeFirm) {
      setJobs([])
      return
    }
    setLoading(true)
    setError('')
    void supabase
      .from('compliance_jobs')
      .select('id, title, status, priority, due_date')
      .eq('firm_id', activeFirm.id)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setError(error.message)
        else setJobs((data as JobRow[]) ?? [])
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeFirm])

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-brand-accent/80">
          Compliance
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-100">
          Compliance Jobs
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {isAdmin
            ? 'Track GST returns, audits, ROC filings and other recurring work for this firm.'
            : 'Jobs assigned to your firm. Updates you make here are visible to admins.'}
        </p>
      </header>

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <section className="rounded-xl border border-brand-border bg-brand-panel">
        <div className="flex items-center justify-between border-b border-brand-border px-4 py-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Recent jobs
          </h2>
          <span className="text-xs text-slate-500">Most recent 50</span>
        </div>

        <div className="divide-y divide-brand-border">
          {loading && jobs.length === 0 && (
            <p className="px-4 py-6 text-sm text-slate-400">Loading jobs...</p>
          )}
          {!loading && jobs.length === 0 && (
            <div className="px-4 py-10 text-center text-sm text-slate-400">
              No compliance jobs yet.
              {isAdmin
                ? ' Job creation UI will land alongside the audit module in a later phase.'
                : ' Once an admin creates jobs you will see them here.'}
            </div>
          )}
          {jobs.map((job) => (
            <div
              key={job.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-slate-100">{job.title}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Priority: <span className="capitalize">{job.priority}</span>
                  {job.due_date ? ` · Due ${job.due_date}` : ''}
                </p>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusClass(
                  job.status
                )}`}
              >
                {job.status.replace('_', ' ')}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
