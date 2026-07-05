import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { supabase } from '../lib/supabase'

type CheckEmailState = {
  email?: string
  next?: string
}

const RESEND_COOLDOWN_SECONDS = 60

export default function CheckEmail() {
  const location = useLocation()
  const state = (location.state ?? {}) as CheckEmailState
  const email = state.email ?? ''
  const nextParam = state.next ? `?next=${encodeURIComponent(state.next)}` : ''

  const [resendStatus, setResendStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [resendMessage, setResendMessage] = useState('')
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(id)
  }, [cooldown])

  const handleResend = async () => {
    if (!email || cooldown > 0) return
    setResendStatus('sending')
    setResendMessage('')

    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/login${nextParam}`,
      },
    })

    if (error) {
      setResendStatus('error')
      setResendMessage(error.message || 'Could not resend right now. Please try again shortly.')
      return
    }

    setResendStatus('sent')
    setResendMessage('Confirmation email sent. Check your inbox (and spam folder).')
    setCooldown(RESEND_COOLDOWN_SECONDS)
  }

  const targetCopy = state.next?.startsWith('/accept-invite')
    ? 'accept your invite'
    : 'set up your workspace'

  return (
    <AuthShell
      title="Verify your email"
      subtitle={
        email
          ? `We sent a confirmation link to ${email}. Click it to activate your account, then log in to ${targetCopy}.`
          : `Check your inbox for a confirmation link from Supabase. After verifying, log in to ${targetCopy}.`
      }
      footer={
        <Link to={`/login${nextParam}`} className="text-brand-accent hover:underline">
          Go to login
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-brand-border bg-[#0b1220] p-4 text-sm text-slate-300">
          <p className="font-medium text-slate-100">Didn't get the email?</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-400">
            <li>Check the spam / promotions folder.</li>
            <li>Make sure the email address you used is correct.</li>
            <li>Use the resend button below (one per minute).</li>
          </ul>
        </div>

        {email ? (
          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resendStatus === 'sending' || cooldown > 0}
            className="w-full rounded-lg border border-brand-accent/60 bg-brand-accent/10 px-4 py-2.5 text-sm font-semibold text-brand-accent transition hover:bg-brand-accent/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {resendStatus === 'sending'
              ? 'Resending...'
              : cooldown > 0
                ? `Resend available in ${cooldown}s`
                : 'Resend confirmation email'}
          </button>
        ) : (
          <p className="rounded-md border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            We don't have your email on this device. Open the original signup tab or sign up again to resend.
          </p>
        )}

        {resendMessage && (
          <p
            className={`rounded-md px-3 py-2 text-sm ${
              resendStatus === 'error'
                ? 'border border-red-500/30 bg-red-500/10 text-red-300'
                : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {resendMessage}
          </p>
        )}

        <p className="text-center text-xs text-slate-500">
          Already verified?{' '}
          <Link to={`/login${nextParam}`} className="text-brand-accent hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </AuthShell>
  )
}
