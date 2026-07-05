# `send-invite-email` Edge Function

Sends an email containing the `/accept-invite?token=...` link to a teammate
right after `public.create_invite(...)` succeeds. Frontend wiring lives in
`frontend/src/pages/Dashboard.tsx`.

## Why an Edge Function and not a backend route?

- The browser cannot hold the Resend API key (any user could read it).
- The local FastAPI backend is only running when the user's machine is on,
  so emails would silently fail to be sent.
- A Supabase Edge Function runs in Supabase's Deno runtime, has access to
  secrets, and can be reached from any client. The user's JWT is forwarded,
  so RLS still gates which invites the caller is allowed to email.

## Security model

- The caller MUST send their Supabase JWT in the `Authorization` header.
- The function creates a user-scoped Supabase client with that JWT, so when
  it reads `public.invites` the RLS policy "Firm admins can view invites"
  applies. A non-admin cannot trigger an email even if they guess an
  `invite_id`.
- The Resend API key never leaves the Edge runtime.

## One-time setup

1. **Create a Resend account** at <https://resend.com/signup>.
   The free tier covers 100 emails/day and 3,000/month.

2. **Get an API key** at <https://resend.com/api-keys>.
   Save it somewhere safe. You will only see it once.

3. **(Optional but recommended) Verify a sending domain.**
   Resend's `onboarding@resend.dev` works for testing but only sends to the
   address that owns the Resend account. To send to anyone else, add a
   domain at <https://resend.com/domains> and follow the DNS instructions.

4. **Set the secrets in Supabase** from the project root:

   ```powershell
   # Resend API key (required)
   supabase secrets set RESEND_API_KEY=re_your_actual_key_here

   # From-address (optional; defaults to the Resend test sender)
   # Use this once you have a verified domain:
   supabase secrets set EMAIL_FROM="Audit Local <invites@yourdomain.com>"
   ```

   `SUPABASE_URL` and `SUPABASE_ANON_KEY` are auto-populated by Supabase
   for every Edge Function — you do not need to set them.

5. **Deploy the function:**

   ```powershell
   supabase functions deploy send-invite-email
   ```

   To redeploy after edits, run the same command. Logs:

   ```powershell
   supabase functions logs send-invite-email --tail
   ```

## Request / response shape

```http
POST /functions/v1/send-invite-email
Authorization: Bearer <user JWT>
Content-Type: application/json

{
  "invite_id": "<uuid returned by create_invite>",
  "accept_url": "https://app.example.com"
}
```

Successful response:

```json
{ "ok": true, "sent_to": "teammate@example.com", "provider_id": "..." }
```

Failure responses include a descriptive `error` string and the appropriate
HTTP status (`401` unauthenticated, `404` invite not visible / not yours,
`409` invite is no longer pending, `502` Resend rejected the message).

## Local testing (optional)

```powershell
supabase functions serve send-invite-email --env-file ./.env.local
```

Where `./.env.local` contains:

```
RESEND_API_KEY=re_...
EMAIL_FROM=Audit Local <onboarding@resend.dev>
```

Then in the frontend `.env`, set:

```
VITE_SUPABASE_FUNCTIONS_URL=http://127.0.0.1:54321/functions/v1
```

(Not needed for production — `supabase-js` resolves the deployed function
URL automatically.)
