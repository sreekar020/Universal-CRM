# Supabase Setup & Expo Connection (Sprint 2.1)

UnivCRM uses Supabase Auth, database profiles, preferences and active memberships. CRM records still use local fixtures. See [authentication](authentication.md) for native setup and [verification](sprint-2.3-verification.md) for test results.

---

## 1. Installed Dependencies

Runtime dependencies (installed via `npx expo install` to match Expo SDK 57):

- `@supabase/supabase-js` (`^2.120.1`) — official Supabase client SDK
- `react-native-url-polyfill` (`^4.0.0`) — WHATWG `URL` / `URLSearchParams` polyfill required by React Native
- `expo-secure-store` (`~57.0.4`, already installed & registered in `app.json` plugins) — native encrypted key-value storage

Development dependency:

- `supabase` (`^3.7.0`) — Supabase CLI (`npx supabase`)

> Existing dependencies were not upgraded. Express, Prisma, and separate PostgreSQL servers are not used.

---

## 2. Environment Configuration

Copy the template in the project root:

```powershell
Copy-Item .env.example .env
```

Set these two public variables in `.env`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://<YOUR_PROJECT_REF>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<YOUR_KEY>
```

### Validation (`src/lib/env.ts`)

`getSupabaseEnv()` validates configuration using static `process.env.EXPO_PUBLIC_*` reads (required for Expo bundle-time inlining):

- Both variables must be present and non-empty.
- `EXPO_PUBLIC_SUPABASE_URL` must be a valid `https://` URL (`http://` is permitted only for `localhost`, `127.0.0.1`, or `10.0.2.2`).
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` rejects `sb_secret_*` keys and JWTs with `role: "service_role"` without logging key values.

Root `.gitignore` excludes `.env` and `.env.*` while keeping `.env.example` tracked.

---

## 3. Supabase Client & Storage Architecture

Created modules:

- **`src/lib/env.ts`** — environment validation with safe error messages.
- **`src/lib/secureStorage.ts`** — platform-safe storage adapter:
  - **Native (iOS/Android):** `createChunkedSecureStorage(SecureStore)` solves `expo-secure-store`'s ~2048-byte per-value limit and `[A-Za-z0-9._-]` key restrictions using:
    - Collision-free reversible key encoding (`encodeStorageKey`)
    - UTF-8 byte-safe chunking capped at 1500 bytes per chunk (`splitUtf8ByByteLimit`) — never splits multi-byte code points or truncates sessions
    - Dual-generation (`A`/`B`) atomic pointer commit (`.meta`) so a mid-write crash/failure preserves the prior valid session
    - Serialized async promise mutex queue preventing interleaved writes
  - **Web:** `createWebStorage()` wraps `window.localStorage` (with an SSR in-memory fallback when `window` is unavailable).
- **`src/lib/supabase.ts`** — singleton client exporting `supabase` and `getSupabaseClient()`:
  - Loads `react-native-url-polyfill/auto` first
  - Configures `autoRefreshToken: true`, `persistSession: true`, `detectSessionInUrl: false`
  - Uses `@supabase/supabase-js` v2.120+ built-in lockless refresh coordination (the legacy `lock` option is deprecated in v2.120+ and slated for removal in v3); native storage writes are serialized by the adapter's mutex
  - Registers a single `AppState` listener on native platforms to call `startAutoRefresh()` on `'active'` and `stopAutoRefresh()` when backgrounded
- **`src/lib/supabaseHealthCheck.ts`** — development-only connectivity verifier (`checkSupabaseConnection()`).

---

## 4. Supabase CLI Initialization & Linking

The CLI directory has been initialized (`npx supabase init --yes`), creating `supabase/config.jsonc`, `supabase/.gitignore`, and `supabase/README.md`.

To authenticate and link your hosted development project, run these commands **directly in your own terminal** (enter credentials only in the terminal prompt):

```powershell
# 1. Authenticate with your Supabase account (opens browser or prompts for token)
npx supabase login

# 2. Link the local project to your hosted dev project ref
npx supabase link --project-ref <YOUR_PROJECT_REF>

# 3. Verify link status
npx supabase projects list
```

> Do not apply database schema migrations or push SQL in Sprint 2.1.

---

## 5. Connection Verification Procedure

`checkSupabaseConnection()` performs a **non-mutating** verification in three steps without creating users or tables or printing credentials:

1. Validates `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` via `getSupabaseEnv()`.
2. Initializes the singleton `supabase` client and runs `getSession()` to verify client + storage adapter startup.
3. Sends `GET <supabase-url>/auth/v1/settings` with the `apikey` header and an `AbortController` timeout:
   - **HTTP 200:** Project is reachable and publishable key is accepted.
   - **HTTP 401/403:** Project is reachable, but the publishable key was rejected.
   - **Timeout / network error:** Handled cleanly and reported as `stage: 'network'`.

**Important:** Passing this check verifies *network reachability and API key acceptance only*. It does **not** verify database tables, RLS policies, or CRUD queries (Sprint 2.2).

---

## 6. Security Requirements

- Never commit `.env`, access tokens, database passwords, service role keys, or `sb_secret_*` keys.
- Only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may be bundled in the Expo client.
- Never log raw API keys, JWTs, or session payloads in console output or error messages.
- Rotate keys immediately in the Supabase Dashboard if a secret or `.env` file is ever exposed.

---

## 7. Known Limitations (Sprint 2.1)

- `expo-secure-store` does not support web; web builds use `localStorage`.
- `expo-secure-store` requires a physical device/simulator build (or Expo Go) to exercise native Keychain/Keystore encryption end to end.

---

## 8. Running the Application

After editing `.env`, restart Metro with a cleared cache so Expo re-inlines environment variables:

```powershell
npx expo start -c
```

Available scripts:

```powershell
npm run start     # Start Expo dev server
npm run android   # Launch on Android emulator / device
npm run ios       # Launch on iOS simulator / device
npm run web       # Launch in web browser
npx tsc --noEmit  # Run strict TypeScript check
```


## Email sign-in

Keep Confirm Email disabled for immediate registration. Allow universal-crm://auth/callback and universal-crm://auth/reset-password in Authentication > URL Configuration. Restart the isolated stack after changing supabase/config.jsonc. Use a native development build. The linked project eglqwoptqbposjmljdah is marked production by the CLI. Never run local fixture tests against it.

## Password reset codes

See [email authentication](authentication.md) for the OTP template and activation steps. The hosted recovery email must include {{ .Token }} before enabling OTP mode. The local stack already uses the code template.
