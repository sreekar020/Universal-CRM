# UnivCRM Database Relationships & Indexes

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 id"
    PROFILES ||--|| USER_PREFERENCES : "1:1 user_id"
    PROFILES ||--o{ WORKSPACE_MEMBERS : "joins"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    PROFILES ||--o{ AUDIT_LOGS : "acts"

    BUSINESS_NICHES ||--o{ WORKSPACES : "configures"
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : "has"
    WORKSPACES ||--o{ TEAM_INVITATIONS : "invites"
    WORKSPACES ||--o{ PIPELINE_STAGES : "defines"
    WORKSPACES ||--o{ CUSTOM_FIELD_DEFINITIONS : "defines"
    WORKSPACES ||--o{ LEADS : "owns"
    WORKSPACES ||--o{ CONTACTS : "owns"
    WORKSPACES ||--o{ TAGS : "owns"
    WORKSPACES ||--o{ TASKS : "owns"
    WORKSPACES ||--o{ DOCUMENTS : "owns"
    WORKSPACES ||--o{ DOCUMENT_SEQUENCES : "configures"
    WORKSPACES ||--o{ NOTIFICATIONS : "scopes"
    WORKSPACES ||--o{ AUDIT_LOGS : "scopes"

    PIPELINE_STAGES ||--o{ LEADS : "classifies (composite FK)"
    WORKSPACE_MEMBERS ||--o{ LEADS : "assigned_to (composite FK)"
    WORKSPACE_MEMBERS ||--o{ TASKS : "assigned_to (composite FK)"

    LEADS ||--o{ LEAD_CONTACTS : "links (composite FK)"
    CONTACTS ||--o{ LEAD_CONTACTS : "links (composite FK)"
    LEADS ||--o{ LEAD_ACTIVITIES : "logs (composite FK)"
    LEADS ||--o{ LEAD_TAGS : "tagged (composite FK)"
    TAGS ||--o{ LEAD_TAGS : "applied (composite FK)"

    LEADS ||--o{ TASKS : "related (composite FK)"
    CONTACTS ||--o{ TASKS : "related (composite FK)"
    LEADS ||--o{ DOCUMENTS : "quoted/billed (composite FK)"
    CONTACTS ||--o{ DOCUMENTS : "billed (composite FK)"
    DOCUMENTS ||--o{ DOCUMENT_LINE_ITEMS : "contains (composite FK)"
```

## 2. Cross-Workspace Isolation Guarantees

Every tenant-owned parent table defines `UNIQUE (workspace_id, id)` (or `UNIQUE (workspace_id, user_id)` for `workspace_members`), and every child reference uses a **composite foreign key** including `workspace_id`. PostgreSQL rejects any cross-workspace link even under privileged SQL connections:

- `leads.(workspace_id, pipeline_stage_id)` → `pipeline_stages.(workspace_id, id)`
- `leads.(workspace_id, assigned_to)` → `workspace_members.(workspace_id, user_id)`
- `lead_contacts.(workspace_id, lead_id)` → `leads.(workspace_id, id)`
- `lead_contacts.(workspace_id, contact_id)` → `contacts.(workspace_id, id)`
- `lead_activities.(workspace_id, lead_id)` → `leads.(workspace_id, id)`
- `lead_tags.(workspace_id, lead_id)` → `leads.(workspace_id, id)`
- `lead_tags.(workspace_id, tag_id)` → `tags.(workspace_id, id)`
- `tasks.(workspace_id, assigned_to)` → `workspace_members.(workspace_id, user_id)`
- `tasks.(workspace_id, lead_id)` → `leads.(workspace_id, id)`
- `tasks.(workspace_id, contact_id)` → `contacts.(workspace_id, id)`
- `documents.(workspace_id, lead_id)` → `leads.(workspace_id, id)`
- `documents.(workspace_id, contact_id)` → `contacts.(workspace_id, id)`
- `document_line_items.(workspace_id, document_id)` → `documents.(workspace_id, id)`

## 3. Performance Indexes (`20261219000700_performance_indexes.sql`)

| Index | Table | Columns / Predicate | Query Pattern |
| --- | --- | --- | --- |
| `idx_workspace_members_user_active` | `workspace_members` | `(user_id, workspace_id) WHERE status='active'` | Login workspace lookup & RLS helper checks |
| `idx_workspaces_created_by` | `workspaces` | `(created_by)` | Creator lookup & FK maintenance |
| `idx_workspaces_niche_id` | `workspaces` | `(niche_id)` | Niche FK maintenance |
| `idx_pipeline_stages_ws_position` | `pipeline_stages` | `(workspace_id, position) WHERE is_active` | Ordered pipeline tabs |
| `idx_custom_fields_ws_position` | `custom_field_definitions` | `(workspace_id, position) WHERE is_active` | Ordered custom field validation/forms |
| `idx_leads_ws_status_created` | `leads` | `(workspace_id, status, created_at DESC) WHERE deleted_at IS NULL` | Leads list newest-first & status filter |
| `idx_leads_ws_stage` | `leads` | `(workspace_id, pipeline_stage_id) WHERE deleted_at IS NULL` | Pipeline stage counts & cards |
| `idx_leads_ws_assignee` | `leads` | `(workspace_id, assigned_to) WHERE deleted_at IS NULL` | Caller RLS & assignee filtering |
| `idx_leads_ws_created_by` | `leads` | `(workspace_id, created_by) WHERE deleted_at IS NULL` | Caller RLS (`created_by = auth.uid()`) |
| `idx_leads_ws_follow_up` | `leads` | `(workspace_id, follow_up_at) WHERE deleted_at IS NULL AND follow_up_at IS NOT NULL` | Dashboard follow-up feed |
| `idx_contacts_ws_name` | `contacts` | `(workspace_id, lower(name)) WHERE deleted_at IS NULL` | Case-insensitive alphabetical contact list |
| `idx_contacts_ws_email` | `contacts` | `(workspace_id, lower(email)) WHERE deleted_at IS NULL AND email IS NOT NULL` | Normalized contact email lookup |
| `idx_lead_contacts_ws_contact` | `lead_contacts` | `(workspace_id, contact_id)` | Reverse lookup for caller contact RLS |
| `idx_lead_tags_ws_tag` | `lead_tags` | `(workspace_id, tag_id)` | Reverse lookup by tag |
| `idx_lead_activities_lead_created` | `lead_activities` | `(workspace_id, lead_id, created_at DESC)` | Lead detail activity timeline |
| `idx_tasks_ws_status_due` | `tasks` | `(workspace_id, status, due_at ASC)` | Today/Upcoming/Overdue task lists |
| `idx_tasks_ws_assignee_due` | `tasks` | `(workspace_id, assigned_to, due_at ASC) WHERE status='pending'` | Member pending task queue |
| `idx_tasks_ws_lead` / `idx_tasks_ws_contact` | `tasks` | `(workspace_id, lead_id/contact_id) WHERE NOT NULL` | Related tasks & FK support |
| `idx_documents_ws_type_created` | `documents` | `(workspace_id, type, created_at DESC)` | Quotes & Invoices listing |
| `idx_documents_ws_status` | `documents` | `(workspace_id, status)` | Draft/Sent/Paid filter chips |
| `idx_documents_ws_contact` / `idx_documents_ws_lead` | `documents` | `(workspace_id, contact_id/lead_id) WHERE NOT NULL` | Related documents & FK support |
| `idx_doc_line_items_doc_position` | `document_line_items` | `(workspace_id, document_id, position ASC)` | Ordered invoice/quote preview |
| `idx_notifications_recipient_unread` | `notifications` | `(recipient_user_id, created_at DESC) WHERE read_at IS NULL` | Unread badge count & inbox |
| `idx_notifications_recipient_ws_created` | `notifications` | `(recipient_user_id, workspace_id, created_at DESC)` | Workspace-scoped inbox |
| `idx_audit_logs_ws_created` | `audit_logs` | `(workspace_id, created_at DESC)` | Owner audit timeline |
| `idx_audit_logs_ws_entity` | `audit_logs` | `(workspace_id, entity_type, entity_id)` | Per-record audit trail |

*28 custom `idx_*` indexes plus 2 partial unique indexes (`uq_team_invitations_active`, `uq_documents_ws_number`) = 30 explicit index objects. Redundant indexes are avoided where UNIQUE constraints (`workspace_members`, `pipeline_stages`, `custom_field_definitions`, `tags`, `document_sequences`) already provide backing B-tree indexes.*

