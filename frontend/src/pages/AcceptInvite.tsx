import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

export default function AcceptInvite() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading, refreshMemberships } = useAuth()
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const token = searchParams.get('token') ?? ''
  const nextPath = useMemo(() => `/accept-invite?token=${encodeURIComponent(token)}`, [token])

  useEffect(() => {
    if (!user || !token || loading || status !== 'idle') return

    const accept = async () => {
      setStatus('working')
      const { error } = await supabase.rpc('accept_invite', { p_token: token })
      if (error) {
        setStatus('error')
        setMessage(error.message)
        return
      }
      await refreshMemberships()
      setStatus('done')
      setMessage('Invite accepted. You now have access to this workspace.')
    }

    void accept()
  }, [loading, refreshMemberships, status, token, user])

  if (!token) {
    return (
      <AuthShell title="Invalid invite link" subtitle="The invite token is missing or malformed.">
        <Link to="/login" className="text-brand-accent hover:underline">
          Go to login
        </Link>
      </AuthShell>
    )
  }

  if (loading) {
    return (
      <AuthShell title="Joining workspace" subtitle="Checking your session...">
        <p className="text-sm text-slate-400">Please wait...</p>
      </AuthShell>
    )
  }

  if (!user) {
    return (
      <AuthShell
        title="Join workspace"
        subtitle="Log in or create an account using the same email that received this invite."
        footer={
          <>
            <Link
              to={`/login?next=${encodeURIComponent(nextPath)}`}
              className="text-brand-accent hover:underline"
            >
              Log in
            </Link>
            {' · '}
            <Link
              to={`/signup?next=${encodeURIComponent(nextPath)}`}
              className="text-brand-accent hover:underline"
            >
              Create account
            </Link>
          </>
        }
      >
        <p className="text-sm text-slate-400">
          You'll be brought right back here after authenticating.
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Join workspace">
      {status === 'working' && (
        <p className="text-sm text-slate-400">Accepting your invite...</p>
      )}
      {status === 'done' && (
        <div className="space-y-4">
          <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            {message}
          </p>
          <button
            type="button"
            onClick={() => navigate('/dashboard', { replace: true })}
            className="w-full rounded-lg bg-brand-accent px-4 py-2.5 text-sm font-semibold text-black transition hover:brightness-105"
          >
            Go to dashboard
          </button>
        </div>
      )}
      {status === 'error' && (
        <div className="space-y-3">
          <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {message || 'Could not accept invite.'}
          </p>
          <Link to="/dashboard" className="text-sm text-brand-accent hover:underline">
            Go to dashboard
          </Link>
        </div>
      )}
    </AuthShell>
  )
}
