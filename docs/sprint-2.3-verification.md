# Sprint 2.3 verification

**Registration update** ? The matrix below records the original confirmation-required run. Signup now uses automatic confirmation locally and on the linked project. The revised Auth test replaces signup email checks with immediate session, auto-confirmation, no signup email and generic duplicate rejection checks. Recovery still uses email.

Implementation is in place. Native acceptance, hosted redirect review and expiry tests remain open.

## Email code recovery update

The original recovery-link scenarios below describe the earlier build. The local Auth and Mailpit suite now confirms an eight-digit code and no reset link in the email, rejects malformed, incorrect, expired and replayed codes, verifies resend, and checks that only the new password works. The expiry test ages the disposable local user's recovery timestamp by two hours. The bootstrap simulation verifies that a successful code check opens recovery, user updates stay on the reset screen, and successful reset ends in sign-out. No real hosted email or physical device was tested.

## Reproduce

From the project root on Windows with Docker and the isolated Universal_CRM stack, use the following commands. Restart an older local stack with a normal backed-up stop and start to apply the email settings. Do not use a hosted URL for fixture tests.

```powershell
npx supabase start
node supabase/tests/auth.mjs
node supabase/tests/bootstrap.mjs
node --env-file=.env supabase/tests/storage.mjs
Get-Content -Raw supabase/tests/rls_security_test.sql | docker exec -i supabase_db_Universal_CRM psql -U postgres -v ON_ERROR_STOP=1
npx tsc --noEmit
npx expo lint
npx expo install --check
npx expo export --platform android --output-dir .expo/sprint23 --max-workers 2
```

The Auth test transpiles the application services and supplies an isolated SDK client with memory storage. It reads Mailpit and uses a local privileged fixture client for setup and teardown only. The first expanded cleanup failed due to related records. Those fixtures were removed, cleanup now deletes generated child rows first, and a clean rerun ended with zero users and workspaces. The bootstrap simulation substitutes native events and server responses while exercising the real Zustand account store and QueryClient. The storage test uses an in-memory SecureStore substitute and hosted read-only connectivity checks.

## Requested scenarios

| ID | Result | Evidence or remaining check |
|---|---|---|
| 1 | Pass | Local signup |
| 2 | Pass | Invalid registration rejected by Zod |
| 3 | Pass | Weak password rejected by Auth |
| 4 | Pass | Duplicate signup returns pending |
| 5 | Pass | Confirmation required |
| 6 | Pass | Mailpit verification and PKCE exchange |
| 7 | Pass | Resend request and verification |
| 8 | Pending | Real expired verification |
| 9 | Partial | Foreign scheme rejected, malformed server code untested |
| 10–12 | Pass | Successful, wrong password and unconfirmed login |
| 13–14 | Pass | Exactly one row each via single-row queries |
| 15 | Pass | No workspace or membership after signup |
| 16 | Partial | Hostile form fields discarded, direct malicious metadata signup untested |
| 17–21 | Pass | Mailpit recovery, exchange, password change, old rejected and new accepted |
| 22 | Pending | Real expired recovery |
| 23 | Pass | Replayed code rejected |
| 24 | Partial | Service rejects unauthorized reset, manual navigation pending |
| 25 | Partial | Fresh client restored from shared memory, device restart pending |
| 26 | Partial | Explicit refresh successful, natural expiry pending |
| 27 | Pass | Invalid refresh token rejected |
| 28 | Simulation passed | Offline user validation then retry |
| 29 | Pass | SDK session cleared on local logout |
| 30 | Partial | Guest state and cache cleared, back stack pending |
| 31–32 | Simulation passed | Onboarding and ready states, actual screen rendering pending |
| 33 | Simulation passed | Membership error and successful retry |
| 34–35 | Pass | Real active caller memberships, invalid selection and authorized preference |
| 36 | Simulation passed | Previous account query and mock CRM state cleared |
| 37 | Simulation passed | Duplicate delivery consumed once |
| 38–39 | Simulation passed | Initial and foreground links, native OS delivery pending |
| 40 | Pending | No device or configured AVD available |

## Regression and hosted checks

- SQL suite passed through rollback including anonymous denial, tenant isolation, role promotion denial, caller restrictions and final-owner protection. The earlier standalone Data API and owner-race scripts were unavailable. Cross-user profile, preference and membership privacy were not independently retested with two JWTs.
- The previous Sprint 2.1 script was unavailable. Replacement checks passed for hosted HTTP 200 and invalid-key 401, key encoding, large Unicode writes, serialization, failed commit, incomplete read and deletion.
- Hosted univ-CRM (eglqwoptqbposjmljdah) is labeled production by the CLI. Email enabled, autoconfirm disabled, eight matching migration timestamps, 20 public tables and 61 policies verified read-only. Counts do not prove policy definitions unchanged. No hosted signup, recovery, migration or setting change. Verify the redirect allowlist and password requirements in Dashboard before acceptance.
- TypeScript passed. Expo lint passed with 19 unused-code warnings. Expo compatibility passed. Android export passed. No physical screen, iOS or native SecureStore acceptance. npm reported 14 audit findings including one critical during lint tooling installation. No forced upgrades applied.
- Source scan found no active demo authentication, onboarding completion bypass, console calls or application secret credentials. The existing environment validator rejects secret keys. Remaining CRM data is mocked. Workspace creation is deferred.

See [authentication](authentication.md) for native and hosted acceptance steps.
