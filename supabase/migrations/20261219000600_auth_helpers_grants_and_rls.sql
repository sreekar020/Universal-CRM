-- =============================================================================
-- Migration 06: Authorization helpers, protected views/RPCs, grants, and RLS
-- Zero-trust model:
--   - Anonymous users have ZERO access to private CRM data.
--   - Helpers use SECURITY DEFINER with fixed empty search_path solely to avoid
--     RLS recursion on workspace_members and enforce strict tenant checks.
--   - Caller role is blocked from financial columns (leads.estimated_value)
--     via column-level grants + guarded lead_financials view, and blocked from
--     documents/document_line_items/document_sequences via RLS.
--   - team_invitations.token_hash is NEVER granted to anon/authenticated.
-- =============================================================================

-- ── Authorization helper functions ────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_workspace_role(p_workspace_id uuid)
RETURNS public.workspace_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT wm.role
  FROM public.workspace_members wm
  WHERE wm.workspace_id = p_workspace_id
    AND wm.user_id = auth.uid()
    AND wm.status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
      AND wm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_workspace_role(
  p_workspace_id uuid,
  p_roles public.workspace_role[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
      AND wm.status = 'active'
      AND wm.role = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_owner(p_workspace_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.has_workspace_role(p_workspace_id, ARRAY['owner']::public.workspace_role[]);
$$;

CREATE OR REPLACE FUNCTION public.can_access_lead(
  p_workspace_id uuid,
  p_lead_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.leads l
    WHERE l.id = p_lead_id
      AND l.workspace_id = p_workspace_id
      AND l.deleted_at IS NULL
      AND (
        public.has_workspace_role(p_workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
        OR (
          public.has_workspace_role(p_workspace_id, ARRAY['caller']::public.workspace_role[])
          AND (l.assigned_to = auth.uid() OR l.created_by = auth.uid())
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_contact(
  p_workspace_id uuid,
  p_contact_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.contacts c
    WHERE c.id = p_contact_id
      AND c.workspace_id = p_workspace_id
      AND c.deleted_at IS NULL
      AND (
        public.has_workspace_role(p_workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
        OR (
          public.has_workspace_role(p_workspace_id, ARRAY['caller']::public.workspace_role[])
          AND (
            c.created_by = auth.uid()
            OR EXISTS (
              SELECT 1
              FROM public.lead_contacts lc
              WHERE lc.workspace_id = p_workspace_id
                AND lc.contact_id = c.id
                AND public.can_access_lead(p_workspace_id, lc.lead_id)
            )
          )
        )
      )
  );
$$;

-- Restrict helper function execution to authenticated users only
REVOKE ALL ON FUNCTION public.get_workspace_role(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_workspace_role(uuid, public.workspace_role[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_workspace_owner(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_lead(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_contact(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_workspace_role(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_workspace_role(uuid, public.workspace_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_lead(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_contact(uuid, uuid) TO authenticated;

-- ── Protected views & RPC for restricted columns / computed fields ───────────

-- Dynamic overdue status view (inherits caller's RLS via security_invoker = true)
CREATE OR REPLACE VIEW public.tasks_with_status
WITH (security_invoker = true) AS
SELECT
  t.*,
  (t.status = 'pending' AND t.due_at < timezone('utc', now())) AS is_overdue,
  CASE
    WHEN t.status = 'completed' THEN 'completed'
    WHEN t.status = 'cancelled' THEN 'cancelled'
    WHEN t.due_at < timezone('utc', now()) THEN 'overdue'
    ELSE 'pending'
  END AS display_status
FROM public.tasks t;

REVOKE ALL ON public.tasks_with_status FROM PUBLIC, anon;
GRANT SELECT ON public.tasks_with_status TO authenticated;

-- Protected financial view for leads.estimated_value (owner & closer ONLY)
CREATE OR REPLACE VIEW public.lead_financials AS
SELECT
  l.id AS lead_id,
  l.workspace_id,
  l.estimated_value
FROM public.leads l
WHERE l.deleted_at IS NULL
  AND public.has_workspace_role(
    l.workspace_id,
    ARRAY['owner', 'closer']::public.workspace_role[]
  );

REVOKE ALL ON public.lead_financials FROM PUBLIC, anon;
GRANT SELECT ON public.lead_financials TO authenticated;

-- Protected RPC for updating leads.estimated_value (owner & closer ONLY)
CREATE OR REPLACE FUNCTION public.set_lead_estimated_value(
  p_lead_id uuid,
  p_estimated_value numeric(14, 2)
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_workspace_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_estimated_value IS NOT NULL AND p_estimated_value < 0 THEN
    RAISE EXCEPTION 'estimated_value must be non-negative' USING ERRCODE = '22023';
  END IF;

  SELECT workspace_id INTO v_workspace_id
  FROM public.leads
  WHERE id = p_lead_id AND deleted_at IS NULL;

  IF v_workspace_id IS NULL THEN
    RAISE EXCEPTION 'Lead not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.has_workspace_role(
    v_workspace_id,
    ARRAY['owner', 'closer']::public.workspace_role[]
  ) THEN
    RAISE EXCEPTION 'Only owners and closers can modify lead financial values'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.leads
  SET estimated_value = p_estimated_value
  WHERE id = p_lead_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_lead_estimated_value(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_lead_estimated_value(uuid, numeric) TO authenticated;

-- ── Explicit least-privilege table & column grants ────────────────────────────

-- 1. profiles
GRANT SELECT, UPDATE (full_name, phone, avatar_url) ON public.profiles TO authenticated;

-- 2. workspaces (creation will use atomic SECURITY DEFINER RPC in Sprint 2.4)
GRANT SELECT, UPDATE (name, email, phone, address, currency, timezone, logo_url)
  ON public.workspaces TO authenticated;

-- 3. workspace_members
GRANT SELECT, INSERT, UPDATE (role, status, joined_at), DELETE
  ON public.workspace_members TO authenticated;

-- 4. team_invitations (token_hash explicitly excluded from SELECT!)
GRANT SELECT (
  id, workspace_id, invited_email, normalized_email, role,
  invited_by, status, expires_at, accepted_at, created_at, updated_at
), INSERT (
  workspace_id, invited_email, role, invited_by, token_hash, expires_at
), UPDATE (status, accepted_at)
  ON public.team_invitations TO authenticated;

-- 5. user_preferences
GRANT SELECT, INSERT, UPDATE (
  language, push_notifications_enabled, email_notifications_enabled,
  follow_up_reminders_enabled, whatsapp_sync_enabled
) ON public.user_preferences TO authenticated;

-- 6. business_niches (read-only reference catalog for authenticated users)
GRANT SELECT ON public.business_niches TO authenticated;

-- 7. pipeline_stages
GRANT SELECT, INSERT, UPDATE (label, position, color, is_active, is_won_stage), DELETE
  ON public.pipeline_stages TO authenticated;

-- 8. custom_field_definitions
GRANT SELECT, INSERT, UPDATE (label, is_required, is_sensitive, options, position, is_active), DELETE
  ON public.custom_field_definitions TO authenticated;

-- 9. leads (estimated_value explicitly EXCLUDED from direct authenticated grants)
GRANT SELECT (
  id, workspace_id, name, email, phone, source, pipeline_stage_id,
  assigned_to, created_by, priority, status, notes, custom_fields,
  follow_up_at, created_at, updated_at, deleted_at
), INSERT (
  workspace_id, name, email, phone, source, pipeline_stage_id,
  assigned_to, created_by, priority, status, notes, custom_fields, follow_up_at
), UPDATE (
  name, email, phone, source, pipeline_stage_id, assigned_to,
  priority, status, notes, custom_fields, follow_up_at, deleted_at
), DELETE
  ON public.leads TO authenticated;

-- 10. contacts
GRANT SELECT, INSERT, UPDATE (
  name, email, phone, company, role_label, location, birthday, avatar_url, notes, deleted_at
), DELETE
  ON public.contacts TO authenticated;

-- 11. lead_contacts
GRANT SELECT, INSERT, DELETE ON public.lead_contacts TO authenticated;

-- 12. lead_activities (append-only: no UPDATE or DELETE grants)
GRANT SELECT, INSERT (workspace_id, lead_id, actor_id, type, title, body, metadata)
  ON public.lead_activities TO authenticated;

-- 13. tags
GRANT SELECT, INSERT, UPDATE (name, color), DELETE ON public.tags TO authenticated;

-- 14. lead_tags
GRANT SELECT, INSERT, DELETE ON public.lead_tags TO authenticated;

-- 15. tasks
GRANT SELECT, INSERT, UPDATE (
  title, description, assigned_to, lead_id, contact_id, priority, status, due_at, completed_at
), DELETE
  ON public.tasks TO authenticated;

-- 16. documents
GRANT SELECT, INSERT, UPDATE (
  document_number, lead_id, contact_id, customer_snapshot, business_snapshot,
  currency, issue_date, due_date, status, subtotal, discount, tax_percent,
  tax_amount, total, notes, pdf_storage_path
), DELETE
  ON public.documents TO authenticated;

-- 17. document_line_items
GRANT SELECT, INSERT, UPDATE (description, quantity, unit_price, tax_percent, discount, position), DELETE
  ON public.document_line_items TO authenticated;

-- 18. document_sequences (read + owner config; atomic increment RPC in Sprint 2.9)
GRANT SELECT, INSERT, UPDATE (prefix, padding) ON public.document_sequences TO authenticated;

-- 19. notifications (read own + mark read_at only; no client INSERT/DELETE)
GRANT SELECT, UPDATE (read_at) ON public.notifications TO authenticated;

-- 20. audit_logs (owners read-only; inserts reserved for trusted server functions)
GRANT SELECT ON public.audit_logs TO authenticated;

-- ── Row Level Security Policies ───────────────────────────────────────────────

-- 1. profiles
CREATE POLICY profiles_select_own_or_teammate
  ON public.profiles FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.workspace_members wm_self
      JOIN public.workspace_members wm_other
        ON wm_self.workspace_id = wm_other.workspace_id
      WHERE wm_self.user_id = auth.uid()
        AND wm_self.status = 'active'
        AND wm_other.user_id = profiles.id
        AND wm_other.status = 'active'
    )
  );

CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 2. workspaces
CREATE POLICY workspaces_select_member
  ON public.workspaces FOR SELECT TO authenticated
  USING (public.is_workspace_member(id));

CREATE POLICY workspaces_update_owner
  ON public.workspaces FOR UPDATE TO authenticated
  USING (public.is_workspace_owner(id))
  WITH CHECK (public.is_workspace_owner(id));

-- 3. workspace_members (non-recursive via SECURITY DEFINER helpers)
CREATE POLICY workspace_members_select_member
  ON public.workspace_members FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY workspace_members_insert_owner
  ON public.workspace_members FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE POLICY workspace_members_update_owner
  ON public.workspace_members FOR UPDATE TO authenticated
  USING (public.is_workspace_owner(workspace_id))
  WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE POLICY workspace_members_delete_owner
  ON public.workspace_members FOR DELETE TO authenticated
  USING (public.is_workspace_owner(workspace_id));

-- 4. team_invitations
CREATE POLICY team_invitations_select_owner
  ON public.team_invitations FOR SELECT TO authenticated
  USING (public.is_workspace_owner(workspace_id));

CREATE POLICY team_invitations_insert_owner
  ON public.team_invitations FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_owner(workspace_id)
    AND invited_by = auth.uid()
  );

CREATE POLICY team_invitations_update_owner
  ON public.team_invitations FOR UPDATE TO authenticated
  USING (public.is_workspace_owner(workspace_id))
  WITH CHECK (public.is_workspace_owner(workspace_id));

-- 5. user_preferences
CREATE POLICY user_preferences_select_own
  ON public.user_preferences FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY user_preferences_insert_own
  ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY user_preferences_update_own
  ON public.user_preferences FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 6. business_niches
CREATE POLICY business_niches_select_authenticated
  ON public.business_niches FOR SELECT TO authenticated
  USING (is_active = true);

-- 7. pipeline_stages
CREATE POLICY pipeline_stages_select_member
  ON public.pipeline_stages FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY pipeline_stages_insert_owner
  ON public.pipeline_stages FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE POLICY pipeline_stages_update_owner
  ON public.pipeline_stages FOR UPDATE TO authenticated
  USING (public.is_workspace_owner(workspace_id))
  WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE POLICY pipeline_stages_delete_owner
  ON public.pipeline_stages FOR DELETE TO authenticated
  USING (public.is_workspace_owner(workspace_id));

-- 8. custom_field_definitions
CREATE POLICY custom_fields_select_member
  ON public.custom_field_definitions FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY custom_fields_insert_owner
  ON public.custom_field_definitions FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE POLICY custom_fields_update_owner
  ON public.custom_field_definitions FOR UPDATE TO authenticated
  USING (public.is_workspace_owner(workspace_id))
  WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE POLICY custom_fields_delete_owner
  ON public.custom_field_definitions FOR DELETE TO authenticated
  USING (public.is_workspace_owner(workspace_id));

-- 9. leads
CREATE POLICY leads_select_authorized
  ON public.leads FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
      OR (
        public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
        AND (assigned_to = auth.uid() OR created_by = auth.uid())
      )
    )
  );

CREATE POLICY leads_insert_member
  ON public.leads FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_member(workspace_id)
    AND created_by = auth.uid()
    AND (
      public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
      OR (
        public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
        AND (assigned_to IS NULL OR assigned_to = auth.uid())
      )
    )
  );

CREATE POLICY leads_update_authorized
  ON public.leads FOR UPDATE TO authenticated
  USING (
    deleted_at IS NULL
    AND (
      public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
      OR (
        public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
        AND (assigned_to = auth.uid() OR created_by = auth.uid())
      )
    )
  )
  WITH CHECK (
    public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
    OR (
      public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
      AND (assigned_to = auth.uid() OR created_by = auth.uid())
    )
  );

CREATE POLICY leads_delete_owner
  ON public.leads FOR DELETE TO authenticated
  USING (public.is_workspace_owner(workspace_id));

-- 10. contacts
CREATE POLICY contacts_select_authorized
  ON public.contacts FOR SELECT TO authenticated
  USING (public.can_access_contact(workspace_id, id));

CREATE POLICY contacts_insert_member
  ON public.contacts FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_member(workspace_id)
    AND created_by = auth.uid()
  );

CREATE POLICY contacts_update_owner_closer
  ON public.contacts FOR UPDATE TO authenticated
  USING (
    deleted_at IS NULL
    AND public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
  )
  WITH CHECK (
    public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
  );

CREATE POLICY contacts_delete_owner
  ON public.contacts FOR DELETE TO authenticated
  USING (public.is_workspace_owner(workspace_id));

-- 11. lead_contacts
CREATE POLICY lead_contacts_select_authorized
  ON public.lead_contacts FOR SELECT TO authenticated
  USING (public.can_access_lead(workspace_id, lead_id));

CREATE POLICY lead_contacts_insert_authorized
  ON public.lead_contacts FOR INSERT TO authenticated
  WITH CHECK (
    public.can_access_lead(workspace_id, lead_id)
    AND public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
  );

CREATE POLICY lead_contacts_delete_owner_closer
  ON public.lead_contacts FOR DELETE TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

-- 12. lead_activities (append-only)
CREATE POLICY lead_activities_select_authorized
  ON public.lead_activities FOR SELECT TO authenticated
  USING (public.can_access_lead(workspace_id, lead_id));

CREATE POLICY lead_activities_insert_authorized
  ON public.lead_activities FOR INSERT TO authenticated
  WITH CHECK (
    public.can_access_lead(workspace_id, lead_id)
    AND actor_id = auth.uid()
  );

-- 13. tags
CREATE POLICY tags_select_member
  ON public.tags FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY tags_insert_owner_closer
  ON public.tags FOR INSERT TO authenticated
  WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY tags_update_owner_closer
  ON public.tags FOR UPDATE TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY tags_delete_owner
  ON public.tags FOR DELETE TO authenticated
  USING (public.is_workspace_owner(workspace_id));

-- 14. lead_tags
CREATE POLICY lead_tags_select_authorized
  ON public.lead_tags FOR SELECT TO authenticated
  USING (public.can_access_lead(workspace_id, lead_id));

CREATE POLICY lead_tags_insert_authorized
  ON public.lead_tags FOR INSERT TO authenticated
  WITH CHECK (public.can_access_lead(workspace_id, lead_id));

CREATE POLICY lead_tags_delete_authorized
  ON public.lead_tags FOR DELETE TO authenticated
  USING (public.can_access_lead(workspace_id, lead_id));

-- 15. tasks
CREATE POLICY tasks_select_authorized
  ON public.tasks FOR SELECT TO authenticated
  USING (
    public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
    OR (
      public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
      AND (assigned_to = auth.uid() OR created_by = auth.uid())
    )
  );

CREATE POLICY tasks_insert_member
  ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_member(workspace_id)
    AND created_by = auth.uid()
    AND (
      public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
      OR (
        public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
        AND (assigned_to IS NULL OR assigned_to = auth.uid())
      )
    )
  );

CREATE POLICY tasks_update_authorized
  ON public.tasks FOR UPDATE TO authenticated
  USING (
    public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
    OR (
      public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
      AND (assigned_to = auth.uid() OR created_by = auth.uid())
    )
  )
  WITH CHECK (
    public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
    OR (
      public.has_workspace_role(workspace_id, ARRAY['caller']::public.workspace_role[])
      AND (assigned_to = auth.uid() OR created_by = auth.uid())
    )
  );

CREATE POLICY tasks_delete_owner_closer
  ON public.tasks FOR DELETE TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

-- 16. documents (owner & closer ONLY; callers have ZERO access)
CREATE POLICY documents_select_owner_closer
  ON public.documents FOR SELECT TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY documents_insert_owner_closer
  ON public.documents FOR INSERT TO authenticated
  WITH CHECK (
    public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[])
    AND created_by = auth.uid()
  );

CREATE POLICY documents_update_owner_closer
  ON public.documents FOR UPDATE TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY documents_delete_draft_owner
  ON public.documents FOR DELETE TO authenticated
  USING (
    public.is_workspace_owner(workspace_id)
    AND status = 'draft'
  );

-- 17. document_line_items (owner & closer ONLY)
CREATE POLICY doc_line_items_select_owner_closer
  ON public.document_line_items FOR SELECT TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY doc_line_items_insert_owner_closer
  ON public.document_line_items FOR INSERT TO authenticated
  WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY doc_line_items_update_owner_closer
  ON public.document_line_items FOR UPDATE TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]))
  WITH CHECK (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY doc_line_items_delete_owner_closer
  ON public.document_line_items FOR DELETE TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

-- 18. document_sequences (owner & closer read; owner configure)
CREATE POLICY doc_sequences_select_owner_closer
  ON public.document_sequences FOR SELECT TO authenticated
  USING (public.has_workspace_role(workspace_id, ARRAY['owner', 'closer']::public.workspace_role[]));

CREATE POLICY doc_sequences_insert_owner
  ON public.document_sequences FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_owner(workspace_id));

CREATE POLICY doc_sequences_update_owner
  ON public.document_sequences FOR UPDATE TO authenticated
  USING (public.is_workspace_owner(workspace_id))
  WITH CHECK (public.is_workspace_owner(workspace_id));

-- 19. notifications (recipient only; no client INSERT/DELETE)
CREATE POLICY notifications_select_recipient
  ON public.notifications FOR SELECT TO authenticated
  USING (
    recipient_user_id = auth.uid()
    AND public.is_workspace_member(workspace_id)
  );

CREATE POLICY notifications_update_recipient_read
  ON public.notifications FOR UPDATE TO authenticated
  USING (
    recipient_user_id = auth.uid()
    AND public.is_workspace_member(workspace_id)
  )
  WITH CHECK (
    recipient_user_id = auth.uid()
    AND public.is_workspace_member(workspace_id)
  );

-- 20. audit_logs (owners read-only; no client INSERT/UPDATE/DELETE)
CREATE POLICY audit_logs_select_owner
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_workspace_owner(workspace_id));

