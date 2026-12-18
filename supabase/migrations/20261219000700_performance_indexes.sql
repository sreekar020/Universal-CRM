-- =============================================================================
-- Migration 07: Performance indexes
-- Only justified composite, FK, lookup, and partial indexes.
-- Note: UNIQUE constraints already create backing indexes for:
--   - workspace_members (workspace_id, user_id)
--   - team_invitations active (workspace_id, normalized_email) WHERE status='pending'
--   - pipeline_stages (workspace_id, stage_key) and (workspace_id, id)
--   - custom_field_definitions (workspace_id, field_key)
--   - leads (workspace_id, id)
--   - contacts (workspace_id, id)
--   - tags (workspace_id, normalized_name) and (workspace_id, id)
--   - documents (workspace_id, id) and (workspace_id, document_number)
--   - document_sequences (workspace_id, document_type, period_key)
-- =============================================================================

-- Membership lookups by user across workspaces (RLS & login workspace lookup)
CREATE INDEX idx_workspace_members_user_active
  ON public.workspace_members (user_id, workspace_id)
  WHERE status = 'active';

-- Workspace creator lookup
CREATE INDEX idx_workspaces_created_by
  ON public.workspaces (created_by);

CREATE INDEX idx_workspaces_niche_id
  ON public.workspaces (niche_id);

-- Pipeline stage ordering inside a workspace
CREATE INDEX idx_pipeline_stages_ws_position
  ON public.pipeline_stages (workspace_id, position)
  WHERE is_active = true;

-- Custom field definitions ordered listing inside a workspace
CREATE INDEX idx_custom_fields_ws_position
  ON public.custom_field_definitions (workspace_id, position)
  WHERE is_active = true;

-- Leads list filters, pipeline grouping, assignment scoping, and newest-first sort
CREATE INDEX idx_leads_ws_status_created
  ON public.leads (workspace_id, status, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_leads_ws_stage
  ON public.leads (workspace_id, pipeline_stage_id)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_leads_ws_assignee
  ON public.leads (workspace_id, assigned_to)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_leads_ws_created_by
  ON public.leads (workspace_id, created_by)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_leads_ws_follow_up
  ON public.leads (workspace_id, follow_up_at)
  WHERE deleted_at IS NULL AND follow_up_at IS NOT NULL;

-- Contacts listing and email lookup
CREATE INDEX idx_contacts_ws_name
  ON public.contacts (workspace_id, lower(name))
  WHERE deleted_at IS NULL;

CREATE INDEX idx_contacts_ws_email
  ON public.contacts (workspace_id, lower(email))
  WHERE deleted_at IS NULL AND email IS NOT NULL;

-- Reverse join lookups (PRIMARY KEY is (lead_id, contact_id) / (lead_id, tag_id))
CREATE INDEX idx_lead_contacts_ws_contact
  ON public.lead_contacts (workspace_id, contact_id);

CREATE INDEX idx_lead_tags_ws_tag
  ON public.lead_tags (workspace_id, tag_id);

-- Lead activity timeline (newest first per lead)
CREATE INDEX idx_lead_activities_lead_created
  ON public.lead_activities (workspace_id, lead_id, created_at DESC);

-- Tasks: due-date queries (Today/Upcoming/Overdue), assignee scoping, FK lookups
CREATE INDEX idx_tasks_ws_status_due
  ON public.tasks (workspace_id, status, due_at ASC);

CREATE INDEX idx_tasks_ws_assignee_due
  ON public.tasks (workspace_id, assigned_to, due_at ASC)
  WHERE status = 'pending';

CREATE INDEX idx_tasks_ws_lead
  ON public.tasks (workspace_id, lead_id)
  WHERE lead_id IS NOT NULL;

CREATE INDEX idx_tasks_ws_contact
  ON public.tasks (workspace_id, contact_id)
  WHERE contact_id IS NOT NULL;

-- Documents & line items
CREATE INDEX idx_documents_ws_type_created
  ON public.documents (workspace_id, type, created_at DESC);

CREATE INDEX idx_documents_ws_status
  ON public.documents (workspace_id, status);

CREATE INDEX idx_documents_ws_contact
  ON public.documents (workspace_id, contact_id)
  WHERE contact_id IS NOT NULL;

CREATE INDEX idx_documents_ws_lead
  ON public.documents (workspace_id, lead_id)
  WHERE lead_id IS NOT NULL;

CREATE INDEX idx_doc_line_items_doc_position
  ON public.document_line_items (workspace_id, document_id, position ASC);

-- Notifications inbox (recipient unread/all newest first)
CREATE INDEX idx_notifications_recipient_unread
  ON public.notifications (recipient_user_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE INDEX idx_notifications_recipient_ws_created
  ON public.notifications (recipient_user_id, workspace_id, created_at DESC);

-- Audit logs timeline per workspace and entity
CREATE INDEX idx_audit_logs_ws_created
  ON public.audit_logs (workspace_id, created_at DESC);

CREATE INDEX idx_audit_logs_ws_entity
  ON public.audit_logs (workspace_id, entity_type, entity_id);

