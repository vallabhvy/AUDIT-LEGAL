// =============================================================================
// send-invite-email
//
// Edge Function that emails an invite link to a teammate. Called by the
// frontend right after `public.create_invite(...)` succeeds.
//
// Security model:
//   - Caller MUST send their Supabase JWT in the Authorization header.
//   - This function creates a user-scoped Supabase client with that JWT, so
//     when it reads `public.invites` the row-level-security policy
//     "Firm admins can view invites" applies. Non-admins simply cannot
//     fetch the invite, so they cannot trigger an email.
//   - The Resend API key never leaves the Edge runtime; it is read from the
//     `RESEND_API_KEY` secret you set with `supabase secrets set ...`.
//
// Required secrets:
//   RESEND_API_KEY  Your Resend API key (https://resend.com/api-keys)
//   EMAIL_FROM      The from address, e.g. "Audit Local <invites@yourdomain.com>"
//                   Defaults to "Audit Local <onboarding@resend.dev>" for testing.
//
// Request body:
//   { invite_id: string, accept_url: string }
//     - invite_id   The id returned by `create_invite` (named `invite_id`).
//     - accept_url  The frontend origin, e.g. "https://app.example.com" or
//                   "http://localhost:5173". The function appends
//                   `/accept-invite?token=...`.
// =============================================================================

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type RequestBody = {
  invite_id?: string
  accept_url?: string
}

type InviteRow = {
  id: string
  email: string
  role: 'admin' | 'employee'
  token: string
  status: string
  expires_at: string
  firm: { name: string } | null
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildEmail(opts: {
  firmName: string
  inviterEmail: string
  role: string
  link: string
  expiresAt: string
}) {
  const { firmName, inviterEmail, role, link, expiresAt } = opts
  const safeFirm = escapeHtml(firmName)
  const safeRole = escapeHtml(role)
  const safeInviter = escapeHtml(inviterEmail)
  const safeLink = escapeHtml(link)
  const expiry = new Date(expiresAt).toUTCString()

  const subject = `You have been invited to join ${firmName} on Audit Local`

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#0a0f1e;font-family:Inter,Arial,sans-serif;color:#e5e7eb;">
    <div style="max-width:560px;margin:0 auto;padding:32px 24px;">
      <p style="font-size:12px;letter-spacing:0.3em;text-transform:uppercase;color:#c9a84c;margin:0 0 24px;">Audit Local</p>
      <h1 style="font-size:22px;line-height:1.3;color:#f9fafb;margin:0 0 16px;">You're invited to join ${safeFirm}</h1>
      <p style="font-size:14px;line-height:1.6;color:#cbd5e1;margin:0 0 16px;">
        ${safeInviter} added you as a <strong>${safeRole}</strong> on <strong>${safeFirm}</strong>.
        Click the button below to accept the invite and set up your access.
      </p>
      <p style="margin:24px 0;">
        <a href="${safeLink}"
           style="display:inline-block;background:#c9a84c;color:#0a0f1e;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px;">
          Accept invite
        </a>
      </p>
      <p style="font-size:12px;line-height:1.6;color:#94a3b8;margin:0 0 8px;">
        Or copy and paste this link into your browser:
      </p>
      <p style="font-size:12px;line-height:1.6;color:#cbd5e1;word-break:break-all;margin:0 0 24px;">
        ${safeLink}
      </p>
      <p style="font-size:12px;color:#64748b;margin:24px 0 0;border-top:1px solid #1f2937;padding-top:16px;">
        This invite expires on ${expiry}. If you weren't expecting it, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>`

  const text = [
    `You have been invited to join ${firmName} on Audit Local.`,
    '',
    `${inviterEmail} added you as a ${role}.`,
    '',
    `Accept the invite: ${link}`,
    '',
    `This invite expires on ${expiry}.`,
  ].join('\n')

  return { subject, html, text }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.toLowerCase().startsWith('bearer ')) {
      return jsonResponse({ error: 'Missing Authorization header' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !anonKey) {
      return jsonResponse({ error: 'Edge function misconfigured (Supabase env)' }, 500)
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: userRes, error: userErr } = await supabase.auth.getUser()
    if (userErr || !userRes.user) {
      return jsonResponse({ error: 'Invalid or expired session' }, 401)
    }

    const inviterEmail = userRes.user.email ?? 'Your teammate'

    let body: RequestBody
    try {
      body = (await req.json()) as RequestBody
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400)
    }

    const inviteId = body.invite_id?.trim()
    const acceptOrigin = body.accept_url?.trim().replace(/\/+$/, '')
    if (!inviteId || !acceptOrigin) {
      return jsonResponse(
        { error: 'invite_id and accept_url are required' },
        400
      )
    }

    if (!/^https?:\/\//i.test(acceptOrigin)) {
      return jsonResponse(
        { error: 'accept_url must start with http(s)://' },
        400
      )
    }

    const { data: invite, error: inviteErr } = await supabase
      .from('invites')
      .select(
        `id, email, role, token, status, expires_at,
         firm:firms ( name )`
      )
      .eq('id', inviteId)
      .single<InviteRow>()

    if (inviteErr || !invite) {
      return jsonResponse(
        { error: 'Invite not found or you do not have access to it' },
        404
      )
    }

    if (invite.status !== 'pending') {
      return jsonResponse(
        { error: `Invite is ${invite.status}; cannot resend.` },
        409
      )
    }

    const firmName = invite.firm?.name ?? 'your workspace'
    const link = `${acceptOrigin}/accept-invite?token=${encodeURIComponent(
      invite.token
    )}`

    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (!resendKey) {
      return jsonResponse(
        { error: 'Email service not configured (RESEND_API_KEY missing)' },
        500
      )
    }

    const fromAddress =
      Deno.env.get('EMAIL_FROM') ?? 'Audit Local <onboarding@resend.dev>'

    const { subject, html, text } = buildEmail({
      firmName,
      inviterEmail,
      role: invite.role,
      link,
      expiresAt: invite.expires_at,
    })

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [invite.email],
        subject,
        html,
        text,
      }),
    })

    if (!resendRes.ok) {
      const errText = await resendRes.text()
      console.error('Resend error', resendRes.status, errText)
      return jsonResponse(
        {
          error: 'Email provider rejected the message',
          provider_status: resendRes.status,
          provider_body: errText,
        },
        502
      )
    }

    const provider = await resendRes.json().catch(() => ({}))
    return jsonResponse({
      ok: true,
      sent_to: invite.email,
      provider_id: (provider as { id?: string }).id ?? null,
    })
  } catch (err) {
    console.error('send-invite-email crashed', err)
    return jsonResponse(
      { error: err instanceof Error ? err.message : String(err) },
      500
    )
  }
})
