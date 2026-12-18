# UnivCRM Database Schema (Sprint 2.2)

Target database: **PostgreSQL 17.12** (Supabase project `univ-CRM`, ref `eglqwoptqbposjmljdah`, region `eu-west-1`).

All 20 application tables live in the `public` schema, use `uuid` primary keys (except natural reference keys `business_niches.id`, `profiles.id`, and `user_preferences.user_id`), `timestamptz` audit timestamps in UTC, and `numeric(14,2)` for all monetary columns.

---

## 1. Frontend-to-Database Field Mapping

| Frontend Model / Source | Database Table | Key Mapping Notes |
| --- | --- | --- |
| `auth.users` (Supabase managed) | `profiles`, `user_preferences` | Auto-provisioned by `on_auth_user_created` trigger (`handle_new_user`). Never stores passwords or roles. |
| `Workspace` (`src/types/models.ts`) | `workspaces` | `ownerId` → `created_by` + active `owner` row in `workspace_members` (atomic RPC deferred to Sprint 2.4). Adds `currency` (`'INR'`), `timezone` (`'Asia/Kolkata'`), `logo_url`. |
| `BusinessNiche` (`src/types/niche.ts`) | `business_niches` | Exact 4 IDs: `real-estate`, `marketing-agency`, `gym-fitness`, `travel-tours`. Templates stored as validated JSONB. |
| `PipelineStage` (`src/types/niche.ts`) | `pipeline_stages` | `id` → `stage_key` (unique per workspace), `order` → `position`, adds `color`, `is_active`, `is_won_stage`. |
| `customFields: string[]` (`src/types/niche.ts`) | `custom_field_definitions` | Workspace copy with `field_key`, `label`, `field_type`, `is_required`, `is_sensitive` (`health_conditions = true`), `options` JSONB, `position`, `is_active`. |
| `Lead` (`src/types/models.ts`) | `leads` | `stageId` → `pipeline_stage_id` (UUID FK), `assigneeId` → `assigned_to`, `followUpAt` → `follow_up_at`, `customFields` → `custom_fields` JSONB. Adds `estimated_value` (column-protected), `priority`, `status`, `deleted_at`. |
| `Contact` (`src/types/models.ts`) + `CONTACT_META` | `contacts` | Preserves `name`, `email`, `phone`, `company`, `avatar_url`, plus `role_label`, `location`, `birthday`, `notes`, `deleted_at`. |
| `Contact.leadIds` (`src/types/models.ts`) | `lead_contacts` | Normalized many-to-many join with same-workspace composite FKs. |
| `Activity` (`src/types/models.ts`) | `lead_activities` | Append-only timeline; `userId` → `actor_id` (validated against `auth.uid()`). |
| `customFields.tags` (`src/data/mock.ts`) | `tags` + `lead_tags` | Normalized workspace tags with unique `lower(btrim(name))`. |
| `Task` (`src/types/models.ts`) | `tasks` + `tasks_with_status` view | `status` stores `'pending' | 'completed' | 'cancelled'`. `overdue` is dynamically computed in `tasks_with_status` view as `display_status`. |
| `Document` (`src/types/models.ts`) | `documents` | `taxPercent` → `tax_percent`, adds `document_number`, `lead_id`, `customer_snapshot`, `business_snapshot`, `currency`, `issue_date`, `due_date`, `subtotal`, `discount`, `tax_amount`, `total`, `pdf_storage_path`. |
| `LineItem` (`src/types/models.ts`) | `document_line_items` | `unitPrice` → `unit_price`, adds `tax_percent`, `discount`, `position`. |
| `DOCUMENT_META.ref` (`src/data/mock.ts`) | `document_sequences` | Workspace/type/period numbering configuration (atomic RPC in Sprint 2.9). |
| `AppNotification` (`src/types/models.ts`) | `notifications` | `body` → `message`, `read` → `read_at` (`timestamptz`), `relatedId` → `related_entity_type` + `related_entity_id`. |
| Audit trail | `audit_logs` | Append-only workspace audit history (no passwords, tokens, or sensitive health data). |

---

## 2. Tables Summary (20 Tables)

### Identity & Workspace
1. **`profiles`** — `id` (PK, FK `auth.users`), `full_name`, `phone`, `avatar_url`, `created_at`, `updated_at`.
2. **`workspaces`** — `id` (PK), `name`, `niche_id` (FK `business_niches`), `email`, `phone`, `address`, `currency` (default `'INR'`), `timezone` (default `'Asia/Kolkata'`), `logo_url`, `created_by` (FK `auth.users`), `created_at`, `updated_at`.
3. **`workspace_members`** — `id` (PK), `workspace_id`, `user_id`, `role` (`owner|closer|caller`), `status` (`active|inactive|suspended`), `joined_at`, `created_at`, `updated_at`. `UNIQUE (workspace_id, user_id)`.
4. **`team_invitations`** — `id` (PK), `workspace_id`, `invited_email`, `normalized_email` (generated), `role` (`closer|caller`), `invited_by`, `token_hash` (excluded from API `SELECT` grant), `status`, `expires_at`, `accepted_at`, `created_at`, `updated_at`. Partial unique index on `(workspace_id, normalized_email) WHERE status = 'pending'`.
5. **`user_preferences`** — `user_id` (PK, FK `profiles`), `language`, `push_notifications_enabled`, `email_notifications_enabled`, `follow_up_reminders_enabled`, `whatsapp_sync_enabled`, `created_at`, `updated_at`.

### Business Configuration
6. **`business_niches`** — `id` (PK, 4 fixed IDs), `title`, `description`, `pipeline_label`, `default_pipeline_stages` (validated JSONB), `default_custom_fields` (validated JSONB), `sort_order`, `is_active`, `created_at`, `updated_at`.
7. **`pipeline_stages`** — `id` (PK), `workspace_id`, `stage_key`, `label`, `position`, `color`, `is_active`, `is_won_stage`, `created_at`, `updated_at`. `UNIQUE (workspace_id, stage_key)` & `UNIQUE (workspace_id, id)`.
8. **`custom_field_definitions`** — `id` (PK), `workspace_id`, `field_key`, `label`, `field_type`, `is_required`, `is_sensitive`, `options` (JSONB array), `position`, `is_active`, `created_at`, `updated_at`. `UNIQUE (workspace_id, field_key)`.

### Core CRM
9. **`leads`** — `id` (PK), `workspace_id`, `name`, `email`, `phone`, `source`, `pipeline_stage_id`, `assigned_to`, `created_by`, `estimated_value` (`numeric(14,2)`, column-protected), `priority`, `status`, `notes`, `custom_fields` (validated JSONB), `follow_up_at`, `created_at`, `updated_at`, `deleted_at`.
10. **`contacts`** — `id` (PK), `workspace_id`, `name`, `email`, `phone`, `company`, `role_label`, `location`, `birthday`, `avatar_url`, `notes`, `created_by`, `created_at`, `updated_at`, `deleted_at`.
11. **`lead_contacts`** — `workspace_id`, `lead_id`, `contact_id`, `relationship_label`, `created_at`. PK `(lead_id, contact_id)`.
12. **`lead_activities`** — `id` (PK), `workspace_id`, `lead_id`, `actor_id`, `type`, `title`, `body`, `metadata` (JSONB), `created_at`. Append-only.
13. **`tags`** — `id` (PK), `workspace_id`, `name`, `normalized_name` (generated), `color`, `created_at`, `updated_at`. `UNIQUE (workspace_id, normalized_name)`.
14. **`lead_tags`** — `workspace_id`, `lead_id`, `tag_id`, `created_at`. PK `(lead_id, tag_id)`.

### Business Operations
15. **`tasks`** — `id` (PK), `workspace_id`, `title`, `description`, `assigned_to`, `created_by`, `lead_id`, `contact_id`, `priority`, `status` (`pending|completed|cancelled`), `due_at`, `completed_at`, `created_at`, `updated_at`.
16. **`documents`** — `id` (PK), `workspace_id`, `type` (`quote|invoice`), `document_number`, `lead_id`, `contact_id`, `customer_snapshot`, `business_snapshot`, `currency`, `issue_date`, `due_date`, `status` (`draft|sent|accepted|paid|void`), `subtotal`, `discount`, `tax_percent`, `tax_amount`, `total`, `notes`, `pdf_storage_path`, `created_by`, `created_at`, `updated_at`.
17. **`document_line_items`** — `id` (PK), `workspace_id`, `document_id`, `description`, `quantity` (`numeric(12,3)`), `unit_price` (`numeric(14,2)`), `tax_percent` (`numeric(5,2)`), `discount` (`numeric(14,2)`), `position`, `created_at`, `updated_at`.
18. **`document_sequences`** — `id` (PK), `workspace_id`, `document_type`, `period_key`, `prefix`, `next_number`, `padding`, `created_at`, `updated_at`. `UNIQUE (workspace_id, document_type, period_key)`.
19. **`notifications`** — `id` (PK), `workspace_id`, `recipient_user_id`, `type`, `title`, `message`, `related_entity_type`, `related_entity_id`, `read_at`, `created_at`.
20. **`audit_logs`** — `id` (PK), `workspace_id`, `actor_id`, `action`, `entity_type`, `entity_id`, `metadata` (JSONB), `created_at`. Strictly append-only.

---

## 3. Niche Reference Seed Data (`20261219000800_seed_business_niches.sql`)

Seeds **only** the 4 reference templates (zero fake CRM/demo records):

- **`real-estate`** — 6 stages (`Inquiry`, `Site Visit Scheduled`, `Site Visit Done`, `Offer`, `Negotiation`, `Closed`), 4 fields (`Property Type`, `Budget Range`, `Preferred Location`, `Possession Timeline`).
- **`marketing-agency`** — 6 stages (`Inquiry`, `Discovery Call`, `Proposal Sent`, `Negotiation`, `Contract Signed`, `Active Client`), 4 fields (`Service Interest`, `Monthly Budget`, `Current Agency`, `Campaign Type`).
- **`gym-fitness`** — 6 stages (`Enquiry`, `Trial Booked`, `Trial Done`, `Plan Offered`, `Joined`, `Renewal Due`), 4 fields (`Fitness Goal`, `Preferred Plan`, `Health Conditions` [`is_sensitive: true`], `Preferred Timings`).
- **`travel-tours`** — 6 stages (`Inquiry`, `Itinerary Sent`, `Revision`, `Confirmed`, `Payment Received`, `Trip Completed`), 4 fields (`Destination`, `Travel Dates`, `Group Size`, `Budget Per Person`).

---

## 4. Database Functions, Triggers & Views

| Object | Security | Purpose |
| --- | --- | --- |
| `set_updated_at()` | `INVOKER` | Updates `updated_at` timestamp in UTC |
| `is_valid_iso_date(text)` | `INVOKER` | Validates ISO date/timestamp custom fields |
| `is_valid_stage_templates(jsonb)` | `INVOKER` | Validates `business_niches.default_pipeline_stages` |
| `is_valid_custom_field_templates(jsonb)` | `INVOKER` | Validates `business_niches.default_custom_fields` |
| `handle_new_user()` | `DEFINER` | `auth.users` trigger creating `profiles` + default `user_preferences` |
| `guard_profile_immutable()` | `INVOKER` | Blocks changes to `profiles.id` / `created_at` |
| `guard_workspace_immutable()` | `INVOKER` | Blocks changes to `workspaces.id` / `created_by` / `created_at` |
| `guard_workspace_member_integrity()` | `DEFINER` | Acquires per-workspace `pg_advisory_xact_lock`, enforces owner-only role/status edits, and blocks removal/demotion of final active owner (including concurrent requests) |
| `validate_lead_custom_fields()` | `DEFINER` | Validates `leads.custom_fields` against active `custom_field_definitions` (never logs sensitive values) |
| `guard_lead_integrity()` | `DEFINER` | Protects immutable columns, blocks caller reassignment/financial edit/delete, blocks closer delete |
| `guard_contact_immutable()` | `INVOKER` | Blocks changes to immutable contact columns |
| `guard_lead_activity()` | `INVOKER` | Enforces append-only + prevents `actor_id` spoofing |
| `guard_task_integrity()` | `DEFINER` | Manages `completed_at`, blocks caller reassignment & immutable edits |
| `guard_document_immutability()` | `INVOKER` | Freezes non-draft document amounts/details & enforces valid status transitions |
| `guard_document_line_item_parent()` | `DEFINER` | Blocks line-item mutations on non-draft documents |
| `guard_audit_log_append_only()` | `INVOKER` | Blocks all `UPDATE` and `DELETE` on `audit_logs` |
| `get_workspace_role(uuid)` | `DEFINER` | Non-recursive active role lookup for `auth.uid()` |
| `is_workspace_member(uuid)` | `DEFINER` | Non-recursive active membership check |
| `has_workspace_role(uuid, workspace_role[])` | `DEFINER` | Role membership check |
| `is_workspace_owner(uuid)` | `DEFINER` | Active owner check |
| `can_access_lead(uuid, uuid)` | `DEFINER` | Role + assignment scoping for leads |
| `can_access_contact(uuid, uuid)` | `DEFINER` | Role + linked-lead scoping for contacts |
| `set_lead_estimated_value(uuid, numeric)` | `DEFINER` | Owner/closer-only financial update RPC |
| `tasks_with_status` (view) | `INVOKER` | Computes `is_overdue` and `display_status` dynamically |
| `lead_financials` (view) | Owner-invoked w/ role `WHERE` | Exposes `leads.estimated_value` to owner/closer only |

---

## 5. Deletion & Retention Strategy

- **Tenant roots (`workspaces`)**: `ON DELETE RESTRICT` from all tenant tables prevents accidental wiping of financial/CRM data.
- **Financial records (`documents`, `document_line_items`)**: `ON DELETE RESTRICT` on workspace, lead, contact, and document FKs; trigger blocks deleting non-draft documents or editing their line items.
- **Audit trail (`audit_logs`) & activity history (`lead_activities`)**: Append-only triggers block `UPDATE`/`DELETE`. `audit_logs.actor_id` uses `ON DELETE SET NULL` to preserve history.
- **Soft deletion**: `leads.deleted_at` and `contacts.deleted_at` hide records from normal queries while preserving historical references.
- **Tasks**: `lead_id` / `contact_id` use PG17 column-targeted `ON DELETE SET NULL (lead_id)` / `ON DELETE SET NULL (contact_id)` so workspace integrity remains intact.
- **Join tables (`lead_contacts`, `lead_tags`)**: `ON DELETE CASCADE` when a lead, contact, or tag is hard-deleted.

