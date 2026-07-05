import { useEffect, useState } from 'react'
import { useAuth, type MembershipRole } from '../../context/AuthContext'
import { useWorkspace } from '../../context/WorkspaceContext'
import { supabase } from '../../lib/supabase'

type InviteRole = Exclude<MembershipRole, 'owner'>

type InviteRow = {
  id: string
  email: string
  role: InviteRole
  status: string
  expires_at: string
}

const STATUS_BADGE: Record<string, string> = {
  pending: 'border-slate-500/30 bg-slate-500/10 text-slate-300',
  accepted: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  expired: 'border-slate-500/30 bg-slate-500/10 text-slate-400',
  revoked: 'border-red-500/30 bg-red-500/10 text-red-300',
}

function statusClass(status: string) {
  return (
    STATUS_BADGE[status] ?? 'border-slate-500/30 bg-slate-500/10 text-slate-300'
  )
}

export default function Team() {
  const { user } = useAuth()
  const { activeMembership, isAdmin } = useWorkspace()
  const activeFirm = activeMembership?.firm ?? null
  const role = activeMembership?.role ?? null

  const [invites, setInvites] = useState<InviteRow[]>([])
  const [loading, setLoading] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const [actionError, setActionError] = useState('')

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<InviteRole>('employee')
  const [generatedInviteLink, setGeneratedInviteLink] = useState('')
  const [creatingInvite, setCreatingInvite] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!activeFirm || !isAdmin) {
      setInvites([])
      return
    }
    setLoading(true)
    setActionError('')
    void supabase
      .from('invites')
      .select('id, email, role, status, expires_at')
      .eq('firm_id', activeFirm.id)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setActionError(error.message)
        else setInvites((data as InviteRow[]) ?? [])
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeFirm, isAdmin])

  const handleCreateInvite = async () => {
    if (!activeFirm) return
    const trimmedEmail = inviteEmail.trim()
    if (!trimmedEmail) {
      setActionError('Enter an email to invite.')
      return
    }

    setCreatingInvite(true)
    setActionError('')
    setActionMessage('')
    setGeneratedInviteLink('')

    const { data, error } = await supabase.rpc('create_invite', {
      p_firm_id: activeFirm.id,
      p_email: trimmedEmail,
      p_role: inviteRole,
      p_expires_hours: 168,
    })

    if (error) {
      setCreatingInvite(false)
      setActionError(error.message)
      return
    }

    const first = Array.isArray(data) ? data[0] : null
    const token = first?.token as string | undefined
    const inviteId = (first?.invite_id ?? first?.id) as string | undefined
    if (!token || !inviteId) {
      setCreatingInvite(false)
      setActionError('Invite created but token could not be resolved.')
      return
    }

    const link = `${window.location.origin}/accept-invite?token=${encodeURIComponent(
      token
    )}`
    setGeneratedInviteLink(link)
    setInviteEmail('')

    const { data: emailData, error: emailError } =
      await supabase.functions.invoke('send-invite-email', {
        body: {
          invite_id: inviteId,
          accept_url: window.location.origin,
        },
      })

    setCreatingInvite(false)

    if (emailError || (emailData as { error?: string } | null)?.error) {
      const detail =
        (emailData as { error?: string } | null)?.error ??
        emailError?.message ??
        'unknown email error'
      setActionMessage(
        `Invite link generated, but the email could not be sent (${detail}). Share the link manually.`
      )
    } else {
      setActionMessage(
        `Invite emailed to ${trimmedEmail}. The link below is also valid as a backup.`
      )
    }

    const { data: refreshed } = await supabase
      .from('invites')
      .select('id, email, role, status, expires_at')
      .eq('firm_id', activeFirm.id)
      .order('created_at', { ascending: false })
      .limit(50)
    setInvites((refreshed as InviteRow[]) ?? [])
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-brand-accent/80">
          Workspace
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-100">
          Team & Invites
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {isAdmin
            ? 'Invite teammates by email. They will receive a link that ties their account to this firm.'
            : 'You have view-only access to this section.'}
        </p>
      </header>

      {(actionMessage || actionError) && (
        <div className="space-y-2">
          {actionMessage && (
            <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
              {actionMessage}
            </p>
          )}
          {actionError && (
            <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {actionError}
            </p>
          )}
        </div>
      )}

      {isAdmin ? (
        <section className="rounded-xl border border-brand-border bg-brand-panel p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Invite a teammate
          </h2>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="email"
              placeholder="member@email.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="flex-1 rounded-lg border border-brand-border bg-[#0b1220] px-3 py-2 text-sm text-slate-100 outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as InviteRole)}
              className="rounded-lg border border-brand-border bg-[#0b1220] px-3 py-2 text-sm text-slate-100 outline-none focus:border-brand-accent"
            >
              <option value="employee">Employee</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="button"
              onClick={() => void handleCreateInvite()}
              disabled={creatingInvite}
              className="rounded-lg bg-brand-accent px-4 py-2 text-sm font-semibold text-black transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {creatingInvite ? 'Sending...' : 'Send invite'}
            </button>
          </div>

          {generatedInviteLink && (
            <div className="mt-3 rounded-md border border-brand-accent/40 bg-brand-accent/10 p-3 text-xs">
              <p className="mb-1 text-slate-400">
                Backup invite link (share manually if needed)
              </p>
              <p className="break-all font-mono text-brand-accent">
                {generatedInviteLink}
              </p>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-brand-border bg-brand-panel p-5 text-sm text-slate-300">
          <div className="space-y-2">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Signed in as
              </p>
              <p className="font-medium">{user?.email}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">
                Your role
              </p>
              <p className="font-medium capitalize">{role ?? '—'}</p>
            </div>
            <p className="text-xs text-slate-500">
              Ask an admin if you need permission to invite teammates.
            </p>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-brand-border bg-brand-panel">
        <div className="flex items-center justify-between border-b border-brand-border px-4 py-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Recent invites
          </h2>
          <span className="text-xs text-slate-500">Most recent 50</span>
        </div>

        <div className="divide-y divide-brand-border">
          {loading && invites.length === 0 && (
            <p className="px-4 py-6 text-sm text-slate-400">Loading invites...</p>
          )}
          {!loading && invites.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-slate-400">
              No invites yet.
            </p>
          )}
          {invites.map((invite) => (
            <div
              key={invite.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-slate-100">{invite.email}</p>
                <p className="text-xs text-slate-400 capitalize">{invite.role}</p>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${statusClass(
                  invite.status
                )}`}
              >
                {invite.status}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
