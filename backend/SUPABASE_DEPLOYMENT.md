# Supabase Deployment Notes

Apply `supabase_schema.sql` from the Supabase SQL editor (or migration role with equivalent permissions).

## Security Notes For `create_firm_with_owner`

- The function is `SECURITY DEFINER` and should be owned by `postgres`.
- `search_path` is pinned to `public, pg_temp` to prevent object shadowing.
- Execute privilege is restricted:
  - `REVOKE ALL ... FROM PUBLIC`
  - `GRANT EXECUTE ... TO authenticated`
- The function validates `auth.role()` and `auth.uid()` before writes.

## Why This Exists

The onboarding RPC creates both `firms` and `firm_memberships` atomically. This avoids bootstrap deadlocks where strict membership policies would otherwise block the first owner membership insert.

## Post-Deploy Sanity Checks

Run these after deployment:

1. New user signup creates `profiles` row via trigger.
2. Signup flow calls `create_firm_with_owner` and creates:
   - one `firms` row with `created_by = auth.uid()`
   - `workspace_type` set to `solo` or `team`
   - one `firm_memberships` row with role `owner`
3. Re-running onboarding RPC with same slug for same user is idempotent (returns existing firm and ensures owner membership).
4. Re-running with same slug from another user fails with `Firm slug is already in use`.

## Supabase Auth Configuration Checklist

The frontend now relies on email confirmation (signup -> /check-email -> click link -> /login). Verify each setting in the Supabase Dashboard so confirmation emails land reliably:

### 1. URL Configuration

`Authentication > URL Configuration`

- Site URL: `http://localhost:5173`
- Additional Redirect URLs (one per line):
  - `http://localhost:5173/login`
  - `http://localhost:5173/login?next=*`
  - `http://localhost:5173/accept-invite?*`
  - Add the production origin once deployed.

The frontend already passes `emailRedirectTo` of `/login` (with optional `?next=`). Supabase only honors redirects that match an entry in this list.

### 2. Email Templates

`Authentication > Email Templates > Confirm signup`

- Make sure the body still contains `{{ .ConfirmationURL }}` (the confirmation link macro).
- Subject line should mention the product, e.g. "Confirm your Audit Local account".
- Repeat the same audit on `Magic Link` and `Invite user` templates if used.

### 3. Provider Settings

`Authentication > Providers > Email`

- "Confirm email" must be ON (otherwise signup auto-logs the user in and `/check-email` is never reached).
- Optional: turn OFF "Secure email change" only for development.

### 4. Rate Limits

`Authentication > Rate Limits`

- Default plan limits to ~3 emails/hour per IP. Bump signup, OTP, and email change rates while developing if you hit 429s.

### 5. SMTP (recommended for reliability)

The default Supabase SMTP is shared and frequently throttled. Configure a custom SMTP under `Authentication > SMTP Settings` (Resend, Mailgun, AWS SES) for any production-style testing.

### 6. After-config sanity check

1. Sign up with a fresh email at `/signup`.
2. You should be redirected to `/check-email` showing your address.
3. The inbox receives a confirmation email within ~30s. Click the link.
4. The browser lands on `/login` (with `?next=` if applicable).
5. Log in -> redirected to `/dashboard` -> `RequireMembership` redirects to `/onboarding`.
6. Pick solo or team, create the workspace -> back on `/dashboard` with role `owner`.

