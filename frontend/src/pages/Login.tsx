import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import OAuthButtons from '../components/OAuthButtons'
import { supabase } from '../lib/supabase'

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const nextPath = searchParams.get('next') || '/dashboard'

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (loginError) {
      setError(loginError.message)
      setLoading(false)
      return
    }

    navigate(nextPath, { replace: true })
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to continue to your workspace."
      footer={
        <>
          No account yet?{' '}
          <Link
            to={`/signup?next=${encodeURIComponent(nextPath)}`}
            className="text-brand-accent hover:underline"
          >
            Create one
          </Link>
        </>
      }
    >
      <OAuthButtons nextPath={nextPath} onError={setError} />

      <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-[0.3em] text-slate-500">
        <span className="h-px flex-1 bg-brand-border" />
        or with email
        <span className="h-px flex-1 bg-brand-border" />
      </div>

      <form onSubmit={handleLogin} className="space-y-3">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-wide text-slate-400">Email</label>
          <input
            className="w-full rounded-lg border border-brand-border bg-[#0b1220] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-wide text-slate-400">Password</label>
          <input
            className="w-full rounded-lg border border-brand-border bg-[#0b1220] px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30"
            type="password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && (
          <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 w-full rounded-lg bg-brand-accent px-4 py-2.5 text-sm font-semibold text-black transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? 'Logging in...' : 'Log in'}
        </button>
      </form>
    </AuthShell>
  )
}
