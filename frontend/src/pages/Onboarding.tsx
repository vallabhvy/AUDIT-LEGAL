import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { useAuth, type WorkspaceType } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

function deriveSoloName(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null) {
  const fullName = (user?.user_metadata?.full_name as string | undefined) || ''
  const base = fullName.trim() || (user?.email ?? '').split('@')[0] || 'My'
  return `${base} Solo Workspace`
}

export default function Onboarding() {
  const navigate = useNavigate()
  const { user, memberships, membershipsLoading, refreshMemberships } = useAuth()
  const [workspaceType, setWorkspaceType] = useState<WorkspaceType>('team')
  const [firmName, setFirmName] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setError('')
  }, [workspaceType])

  if (!membershipsLoading && memberships.length > 0) {
    return <Navigate to="/dashboard" replace />
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const name = workspaceType === 'solo' ? deriveSoloName(user) : firmName.trim()

    if (!name) {
      setError('Please enter a workspace name.')
      return
    }

    setCreating(true)
    setError('')

    const { error: rpcError } = await supabase.rpc('create_firm_with_owner', {
      p_firm_name: name,
      p_slug: slugify(name) || null,
      p_workspace_type: workspaceType,
    })

    if (rpcError) {
      setError(rpcError.message || 'Could not create workspace. Please try again.')
      setCreating(false)
      return
    }

    await refreshMemberships()
    navigate('/dashboard', { replace: true })
  }

  return (
    <AuthShell
      title="Set up your workspace"
      subtitle="Pick how you'll be using Audit Local. You can always be invited to other workspaces later."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setWorkspaceType('team')}
            className={`rounded-xl border p-4 text-left transition ${
              workspaceType === 'team'
                ? 'border-brand-accent bg-brand-accent/10 ring-2 ring-brand-accent/40'
                : 'border-brand-border hover:border-slate-500'
            }`}
          >
            <p className="text-sm font-semibold text-slate-100">Firm / Team</p>
            <p className="mt-1 text-xs text-slate-400">
              Multiple people. You'll be the owner and can invite admins and employees.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setWorkspaceType('solo')}
            className={`rounded-xl border p-4 text-left transition ${
              workspaceType === 'solo'
                ? 'border-brand-accent bg-brand-accent/10 ring-2 ring-brand-accent/40'
                : 'border-brand-border hover:border-slate-500'
            }`}
          >
            <p className="text-sm font-semibold text-slate-100">Solo freelancer</p>
            <p className="mt-1 text-xs text-slate-400">
              Just you. We'll create a private workspace named after you.
            </p>
          </button>
        </div>

        {workspaceType === 'team' && (
          <div className="space-y-1">
            <label className="text-xs uppercase tracking-wide text-slate-400">Firm name</label>
            <input
              className="w-full rounded-lg border border-brand-border bg-[#0b1220] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30"
              type="text"
              placeholder="Acme Audit Co."
              value={firmName}
              onChange={(e) => setFirmName(e.target.value)}
              required
              autoFocus
            />
          </div>
        )}

        {workspaceType === 'solo' && (
          <div className="rounded-md border border-brand-border bg-[#0b1220] px-3 py-2.5 text-sm text-slate-300">
            Your workspace will be created as{' '}
            <span className="font-semibold text-slate-100">{deriveSoloName(user)}</span>.
          </div>
        )}

        {error && (
          <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={creating}
          className="w-full rounded-lg bg-brand-accent px-4 py-2.5 text-sm font-semibold text-black transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {creating ? 'Creating workspace...' : 'Create workspace'}
        </button>
      </form>
    </AuthShell>
  )
}
