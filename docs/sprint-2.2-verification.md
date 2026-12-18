# Sprint 2.2 Verification & Approval Checklist

## 1. Pre-Implementation Findings

- **Supabase CLI:** `3.7.0` (uses `--remote` flag instead of legacy `--linked`).
- **Target Project:** `univ-CRM`, ref `eglqwoptqbposjmljdah`, region `eu-west-1`, PostgreSQL `17.12.0.010`, PostgREST `17.2`, status `ACTIVE_HEALTHY`.
- **`.env` match:** Confirmed `.env` `EXPO_PUBLIC_SUPABASE_URL` project ref matches `supabase/.temp/project-ref` (`REF_MATCH=True`).
- **Environment label note:** Supabase CLI displays `environment: "production"` because `univ-CRM` is the main branch of the hosted project.
- **Remote baseline:** Empty schema (0 migrations, 0 tables, 0 views, 0 functions, 0 enums).
- **Local Docker status:** Docker CLI `29.3.1` is installed, but the Docker Desktop daemon is **not running** (`dockerDesktopLinuxEngine` pipe unavailable).

---

## 2. Migration Dry-Run Result

Command executed:

```powershell
npx supabase db push --remote --dry-run
```

Result: **Exit 0 (`dryRun: true`, zero changes pushed to remote database).**

Ordered migrations ready for approval:
1. `20261219000100_shared_types_and_utilities.sql`
2. `20261219000200_identity_and_workspaces.sql`
3. `20261219000300_business_niches_and_templates.sql`
4. `20261219000400_crm_tables.sql`
5. `20261219000500_business_operations.sql`
6. `20261219000600_auth_helpers_grants_and_rls.sql`
7. `20261219000700_performance_indexes.sql`
8. `20261219000800_seed_business_niches.sql`

Destructive operations: **None.** (Additive schema creation + 4 idempotent `business_niches` reference template rows via `ON CONFLICT DO UPDATE`.)

---

## 3. Running Repeatable Security Tests (`supabase/tests/rls_security_test.sql`)

The SQL test suite covers all 20 required scenarios inside a `BEGIN ... ROLLBACK` transaction using real `SET LOCAL ROLE anon` / `authenticated` and `request.jwt.claims`.

**Current execution status:** **Not executed yet** because the Docker Desktop daemon is stopped (isolated local Supabase DB unavailable) and remote migrations have not been pushed (awaiting your approval).

Once Docker Desktop is started:

```powershell
npx supabase start
npx supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security_test.sql
```

*(Never run against production user data. Do not treat `postgres` or `service_role` queries as proof that RLS works.)*

---

## 4. Generating TypeScript Types (After Migration Approval)

Once migrations are approved and pushed (`npx supabase db push --remote`):

```powershell
npx supabase gen types --remote --lang typescript --schema public > src/types/database.types.ts
```

Then update `src/lib/supabase.ts` to parameterize `createClient<Database>(...)` (without altering existing mock frontend screens or domain models).

---

## 5. Deferred Functionality (Future Sprints)

- **Sprint 2.3:** Real Supabase Auth integration (login, register, session hydration, password reset).
- **Sprint 2.4:** Atomic workspace creation RPC (creating workspace + owner `workspace_members` row + copying niche `pipeline_stages` and `custom_field_definitions` templates).
- **Sprint 2.5–2.8:** Real CRUD hooks for Leads, Pipeline, Contacts, Tasks, Notifications.
- **Sprint 2.9:** Atomic `document_sequences` numbering RPC, document totals calculation, issuance workflow, and PDF storage.
- **Sprint 2.10:** Team invitation email/WhatsApp delivery, token hashing, and acceptance RPC.

