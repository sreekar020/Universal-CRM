# UnivCRM Row Level Security & Role Permissions

## 1. Security Model Principles

- **RLS enabled immediately on every table** (all 20 tables) inside the same migration that creates the table.
- **Zero-trust grants:** `REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated;` immediately upon creation, followed by explicit least-privilege table/column grants in Migration 06.
- **Anonymous (`anon`) users:** Zero access to private CRM data or helper RPCs.
- **Non-recursive authorization:** Helpers (`get_workspace_role`, `is_workspace_member`, `has_workspace_role`, `is_workspace_owner`, `can_access_lead`, `can_access_contact`) use `SECURITY DEFINER` with `SET search_path = ''` and query `public.workspace_members` directly.
- **No metadata-based authorization:** User-editable `raw_user_meta_data` is never read for roles, workspace ownership, or permissions.
- **Column-level financial & secret protection:**
  - `leads.estimated_value` is excluded from direct `SELECT`/`INSERT`/`UPDATE` grants for `authenticated`. Owners & closers read it via the guarded `public.lead_financials` view and modify it via `public.set_lead_estimated_value(uuid, numeric)`.
  - `team_invitations.token_hash` is excluded from `SELECT` grants for `authenticated`.
  - `notifications` only permits `UPDATE (read_at)` for the recipient; no client `INSERT`/`DELETE`.
  - `audit_logs` is read-only for workspace owners; no client `INSERT`/`UPDATE`/`DELETE`.

---

## 2. Role Permission Matrix

| Resource / Action | Anon | Caller | Closer | Owner |
| --- | :---: | :---: | :---: | :---: |
| `profiles` (read self / active teammates) | — | Yes | Yes | Yes |
| `profiles` (update own name/phone/avatar) | — | Yes | Yes | Yes |
| `user_preferences` (CRUD own) | — | Yes | Yes | Yes |
| `business_niches` (read active catalog) | — | Yes | Yes | Yes |
| `workspaces` (read own workspace) | — | Yes | Yes | Yes |
| `workspaces` (update settings) | — | — | — | Yes |
| `workspace_members` (read team) | — | Yes | Yes | Yes |
| `workspace_members` (insert/role/remove) | — | — | — | Yes* |
| `team_invitations` (read w/o `token_hash`, create, revoke) | — | — | — | Yes |
| `pipeline_stages` / `custom_field_definitions` (read) | — | Yes | Yes | Yes |
| `pipeline_stages` / `custom_field_definitions` (manage) | — | — | — | Yes |
| `leads` (read) | — | Assigned / Created | All in WS | All in WS |
| `leads` (create) | — | Yes (self/unassigned) | Yes | Yes |
| `leads` (update non-financial fields) | — | Assigned / Created (no reassign) | All in WS (can reassign) | All in WS |
| `leads.estimated_value` (`lead_financials` / RPC) | — | — | Yes | Yes |
| `leads` (delete / soft-delete) | — | — | — | Yes |
| `contacts` (read) | — | Linked to own leads / created | All in WS | All in WS |
| `contacts` (create) | — | Yes | Yes | Yes |
| `contacts` (update) | — | — | Yes | Yes |
| `contacts` (delete) | — | — | — | Yes |
| `lead_contacts` (read / link / unlink) | — | Read own leads only | Full in WS | Full in WS |
| `lead_activities` (read / append own `actor_id`) | — | Own leads only | All in WS | All in WS |
| `lead_activities` (update / delete) | — | — | — | — |
| `tags` (read) | — | Yes | Yes | Yes |
| `tags` (create / update) | — | — | Yes | Yes |
| `tags` (delete) | — | — | — | Yes |
| `lead_tags` (read / assign / remove) | — | Own leads only | All in WS | All in WS |
| `tasks` (read / create / update) | — | Own / Assigned (no reassign) | All in WS | All in WS |
| `tasks` (delete) | — | — | Yes | Yes |
| `documents` & `document_line_items` (read / draft edit) | — | — | Yes | Yes |
| `documents` (delete draft only) | — | — | — | Yes |
| `document_sequences` (read) | — | — | Yes | Yes |
| `document_sequences` (configure prefix/padding) | — | — | — | Yes |
| `notifications` (read own / mark `read_at`) | — | Yes | Yes | Yes |
| `audit_logs` (read) | — | — | — | Yes |
| `audit_logs` (insert / update / delete by client) | — | — | — | — |

*\*Final active owner cannot be demoted, deactivated, or deleted, even under concurrent transactions (`guard_workspace_member_integrity` acquires `pg_advisory_xact_lock` per workspace).*

> **Soft-delete note:** On `leads`, `UPDATE` policy permits owners to set `deleted_at = now()`, while `SELECT` hides soft-deleted rows (`deleted_at IS NULL`). Callers and closers are blocked by `guard_lead_integrity()`. Clients performing soft delete should use minimal return representation (`Prefer: return=minimal`).

---

## 3. Sensitive Custom Fields

`gym-fitness.health_conditions` is flagged `is_sensitive: true` in `business_niches` and `custom_field_definitions`.

- Validation triggers (`validate_lead_custom_fields`) never include field values in error messages.
- `audit_logs` and `lead_activities` metadata must never copy health values.
- Additional field-level encryption / restricted clinical views can be layered in future sprints if required for compliance.

