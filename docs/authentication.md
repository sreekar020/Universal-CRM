# Email authentication

The native app uses the Sprint 2.1 Supabase singleton with PKCE, session persistence, auto-refresh and AppState handling. Native storage serializes writes and switches between chunk generations after a successful write. The web adapter uses localStorage, accessible to same-origin scripts. Web email callbacks are unsupported. Do not use Expo Go for custom scheme acceptance.

## Configuration

Enable the email provider and disable Confirm Email. A signup does not prove mailbox ownership. Allow exactly these native destinations in the hosted Auth redirect list alongside any required existing URLs.

- `universal-crm://auth/callback`
- `universal-crm://auth/reset-password`

The callback URL supports legacy account confirmation. The reset URL is only needed for environments still using recovery links. Use a development build with the app.json scheme. Open the latest email on the requesting installation so the SDK can retrieve its verifier. A new request can replace a previous verifier. Never copy callback URLs into logs or tickets.

## Flows

Registration sends normalized email, password and untrusted name and phone metadata directly to Supabase Auth via POST /auth/v1/signup with the public key. The singleton adopts the returned session using setSession. Signup and code-based recovery do not generate PKCE challenges. The SQL trigger creates the profile and preferences. New users receive a session immediately and enter onboarding after membership resolution. Duplicate signups get a generic sign-in or reset suggestion. The login resend option remains for previously unconfirmed accounts. Sign-in uses email and password. The app enforces eight characters, an uppercase letter and a digit for new passwords. The server may impose stronger checks.

Forgot Password sends a recovery email via Supabase Auth. In OTP mode the app sends the normalized address to /auth/v1/recover without a redirect and shows an eight-digit code input. Resend is available after 60 seconds. Supabase verifyOtp with type recovery must issue a session before the app opens Reset Password. The code stays in component memory. Expired, incorrect and reused codes do not unlock the screen. The app rejects reset URLs in OTP mode and checks the current user before updating the password. Interrupted resets sign out on restart.

The local stack uses supabase/templates/recovery.html and eight-digit OTPs. Hosted deployments keep PKCE links until the recovery template is installed. The hosted project rejected the template update with entitlement_required on the free default mailer. After configuring a custom SMTP provider or upgrading the project, set the Reset Password template to that HTML with subject ?Your UnivCRM password reset code?. Confirm the provider sends eight digits, then set EXPO_PUBLIC_RECOVERY_MODE=otp and restart Expo or ship an updated build. Never add SMTP credentials to the app.

After reset the app requests global sign-out. Other devices can retain valid access tokens until expiration. Normal logout requests local scope. The app clears private state before the request and stores a logout flag until cleanup succeeds. A failed request shows a warning and retry. Local clearance cannot guarantee server revocation after a connection failure.

## Routing and data

One listener defers SDK reads outside its callback. Bootstrap validates the user and fetches a user-keyed account query with explicit profile, preferences and active membership columns under RLS. A revision counter guards late results. Changing users clears React Query and resets the mock CRM store. The SDK alone persists tokens. Zustand holds display data and resolution status.

Stack.Protected limits routes to guest, onboarding or CRM. The index sends each group to its entry screen. Failed account reads retry once then show retry and sign-out. Existing authorized selection wins, otherwise the lowest workspace UUID wins. There is no persisted selector. Membership changes require a fresh resolution. CRM data remains simulated. Users without an active membership choose a niche and complete the business form. The authenticated complete_workspace_setup RPC creates the workspace, active owner membership, stages and custom fields in one transaction. It derives identity from auth.uid() and serializes retries by user. Existing active members keep their workspace. After setup the app reloads membership under RLS before opening the dashboard. Restored sessions and subsequent logins use the same lookup.

Run node supabase/tests/auth.mjs against the isolated local stack to test concurrent gym setup, logout, login and session restoration. Run supabase/tests/workspace_setup.sql locally with psql and ON_ERROR_STOP=1 for rollback-only checks of all four templates, isolation and anonymous denial.

## Acceptance

Run the commands in [verification](sprint-2.3-verification.md). Local Mailpit runs on http://127.0.0.1:54324. For Android emulator access use the appropriate emulator host alias for the local API. Test links with the installed app killed and foregrounded, repeat delivery, navigate back after logout, force restart offline and check another account sees no prior data. Test real expiry by waiting past the configured expiry. With explicit approval only, use a controlled hosted mailbox, verify immediate registration and the password reset email and remove that temporary Auth user afterward. Do not reset hosted data.
