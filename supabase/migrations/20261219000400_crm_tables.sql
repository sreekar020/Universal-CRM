-- =============================================================================
-- Migration 04: Core CRM tables (6 tables)
--   9.  leads
--   10. contacts
--   11. lead_contacts
--   12. lead_activities
--   13. tags
--   14. lead_tags
-- All cross-workspace links are strictly blocked via composite foreign keys.
-- =============================================================================

-- 9. leads
CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  email text CHECK (email IS NULL OR (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(email) <= 254)),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 6 AND 20),
  source public.lead_source NOT NULL DEFAULT 'other',
  pipeline_stage_id uuid NOT NULL,
  assigned_to uuid,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  estimated_value numeric(14, 2) CHECK (estimated_value IS NULL OR estimated_value >= 0),
  priority public.lead_priority NOT NULL DEFAULT 'medium',
  status public.lead_status NOT NULL DEFAULT 'open',
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(custom_fields) = 'object'),
  follow_up_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  deleted_at timestamptz,
  CONSTRAINT uq_leads_ws_id UNIQUE (workspace_id, id),
  CONSTRAINT fk_leads_stage_same_ws
    FOREIGN KEY (workspace_id, pipeline_stage_id)
    REFERENCES public.pipeline_stages (workspace_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_leads_assignee_same_ws
    FOREIGN KEY (workspace_id, assigned_to)
    REFERENCES public.workspace_members (workspace_id, user_id) ON DELETE RESTRICT
);

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.leads FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Database-level custom field validation against workspace custom_field_definitions.
-- Avoids logging or surfacing sensitive field values (e.g. health_conditions) in errors.
CREATE OR REPLACE FUNCTION public.validate_lead_custom_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_def record;
  v_val jsonb;
  v_text text;
BEGIN
  IF NEW.custom_fields IS NULL OR jsonb_typeof(NEW.custom_fields) <> 'object' THEN
    RAISE EXCEPTION 'custom_fields must be a JSON object' USING ERRCODE = '22023';
  END IF;

  -- Skip validation for soft-deleted rows being archived
  IF NEW.deleted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  FOR v_def IN
    SELECT field_key, label, field_type, is_required, options, is_sensitive
    FROM public.custom_field_definitions
    WHERE workspace_id = NEW.workspace_id
      AND is_active = true
  LOOP
    v_val := NEW.custom_fields -> v_def.field_key;

    -- Check required fields
    IF v_val IS NULL OR jsonb_typeof(v_val) = 'null'
       OR (jsonb_typeof(v_val) = 'string' AND btrim(v_val #>> '{}') = '') THEN
      IF v_def.is_required THEN
        RAISE EXCEPTION 'Required custom field missing: %', v_def.field_key
          USING ERRCODE = '23502';
      END IF;
      CONTINUE;
    END IF;

    -- Type validation
    CASE v_def.field_type
      WHEN 'text', 'textarea' THEN
        IF jsonb_typeof(v_val) <> 'string' THEN
          RAISE EXCEPTION 'Custom field % must be a string', v_def.field_key
            USING ERRCODE = '22023';
        END IF;
      WHEN 'number' THEN
        IF jsonb_typeof(v_val) <> 'number' THEN
          RAISE EXCEPTION 'Custom field % must be a number', v_def.field_key
            USING ERRCODE = '22023';
        END IF;
      WHEN 'currency' THEN
        IF jsonb_typeof(v_val) <> 'number' OR (v_val #>> '{}')::numeric < 0 THEN
          RAISE EXCEPTION 'Custom field % must be a non-negative number', v_def.field_key
            USING ERRCODE = '22023';
        END IF;
      WHEN 'boolean' THEN
        IF jsonb_typeof(v_val) <> 'boolean' THEN
          RAISE EXCEPTION 'Custom field % must be a boolean', v_def.field_key
            USING ERRCODE = '22023';
        END IF;
      WHEN 'date' THEN
        IF jsonb_typeof(v_val) <> 'string' OR NOT public.is_valid_iso_date(v_val #>> '{}') THEN
          RAISE EXCEPTION 'Custom field % must be a valid ISO date string', v_def.field_key
            USING ERRCODE = '22023';
        END IF;
      WHEN 'select' THEN
        IF jsonb_typeof(v_val) <> 'string' THEN
          RAISE EXCEPTION 'Custom field % must be a string option', v_def.field_key
            USING ERRCODE = '22023';
        END IF;
        v_text := v_val #>> '{}';
        IF NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(v_def.options) AS opt
          WHERE opt = v_text
        ) THEN
          RAISE EXCEPTION 'Custom field % contains an invalid option', v_def.field_key
            USING ERRCODE = '22023';
        END IF;
    END CASE;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_lead_custom_fields() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_leads_validate_custom_fields
  BEFORE INSERT OR UPDATE OF custom_fields, deleted_at ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.validate_lead_custom_fields();

-- Prevent immutable column tampering & caller reassignment
CREATE OR REPLACE FUNCTION public.guard_lead_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.workspace_role;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Immutable lead columns cannot be changed' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    SELECT wm.role INTO v_role
    FROM public.workspace_members wm
    WHERE wm.workspace_id = NEW.workspace_id
      AND wm.user_id = auth.uid()
      AND wm.status = 'active';

    IF TG_OP = 'INSERT' AND v_role = 'caller' THEN
      IF NEW.assigned_to IS NOT NULL AND NEW.assigned_to <> auth.uid() THEN
        RAISE EXCEPTION 'Callers can only assign new leads to themselves or leave them unassigned'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF TG_OP = 'UPDATE' AND v_role = 'caller' THEN
      IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
        RAISE EXCEPTION 'Callers cannot reassign leads' USING ERRCODE = '42501';
      END IF;
      IF NEW.estimated_value IS DISTINCT FROM OLD.estimated_value THEN
        RAISE EXCEPTION 'Callers cannot modify financial values' USING ERRCODE = '42501';
      END IF;
      IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
        RAISE EXCEPTION 'Callers cannot delete leads' USING ERRCODE = '42501';
      END IF;
    END IF;

    IF TG_OP = 'UPDATE' AND v_role = 'closer' THEN
      IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
        RAISE EXCEPTION 'Closers cannot delete leads' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_lead_integrity() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_leads_integrity
  BEFORE INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.guard_lead_integrity();

-- 10. contacts
CREATE TABLE public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  email text CHECK (email IS NULL OR (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(email) <= 254)),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 6 AND 20),
  company text CHECK (company IS NULL OR char_length(company) <= 120),
  role_label text CHECK (role_label IS NULL OR char_length(role_label) <= 60),
  location text CHECK (location IS NULL OR char_length(location) <= 160),
  birthday date,
  avatar_url text CHECK (avatar_url IS NULL OR char_length(avatar_url) <= 2048),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  deleted_at timestamptz,
  CONSTRAINT uq_contacts_ws_id UNIQUE (workspace_id, id)
);

ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.contacts FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_contacts_updated_at
  BEFORE UPDATE ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_contact_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Immutable contact columns cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_contact_immutable() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_contacts_immutable
  BEFORE UPDATE ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.guard_contact_immutable();

-- 11. lead_contacts (many-to-many join, same-workspace enforced)
CREATE TABLE public.lead_contacts (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  lead_id uuid NOT NULL,
  contact_id uuid NOT NULL,
  relationship_label text CHECK (relationship_label IS NULL OR char_length(relationship_label) <= 60),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (lead_id, contact_id),
  CONSTRAINT fk_lead_contacts_lead_same_ws
    FOREIGN KEY (workspace_id, lead_id)
    REFERENCES public.leads (workspace_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_lead_contacts_contact_same_ws
    FOREIGN KEY (workspace_id, contact_id)
    REFERENCES public.contacts (workspace_id, id) ON DELETE CASCADE
);

ALTER TABLE public.lead_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.lead_contacts FROM PUBLIC, anon, authenticated;

-- 12. lead_activities (append-only activity timeline)
CREATE TABLE public.lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  lead_id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  type public.activity_type NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  body text CHECK (body IS NULL OR char_length(body) <= 2000),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_lead_activities_lead_same_ws
    FOREIGN KEY (workspace_id, lead_id)
    REFERENCES public.leads (workspace_id, id) ON DELETE CASCADE
);

ALTER TABLE public.lead_activities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.lead_activities FROM PUBLIC, anon, authenticated;

-- Enforce append-only & prevent actor impersonation
CREATE OR REPLACE FUNCTION public.guard_lead_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    RAISE EXCEPTION 'lead_activities records are append-only' USING ERRCODE = '42501';
  END IF;
  IF auth.uid() IS NOT NULL AND NEW.actor_id <> auth.uid() THEN
    RAISE EXCEPTION 'Cannot create lead activity on behalf of another user' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_lead_activity() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_lead_activities_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.lead_activities
  FOR EACH ROW EXECUTE FUNCTION public.guard_lead_activity();

-- 13. tags
CREATE TABLE public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 40),
  normalized_name text GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  color text CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_tags_ws_normalized_name UNIQUE (workspace_id, normalized_name),
  CONSTRAINT uq_tags_ws_id UNIQUE (workspace_id, id)
);

ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tags FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_tags_updated_at
  BEFORE UPDATE ON public.tags
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. lead_tags (many-to-many join, same-workspace enforced)
CREATE TABLE public.lead_tags (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  lead_id uuid NOT NULL,
  tag_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (lead_id, tag_id),
  CONSTRAINT fk_lead_tags_lead_same_ws
    FOREIGN KEY (workspace_id, lead_id)
    REFERENCES public.leads (workspace_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_lead_tags_tag_same_ws
    FOREIGN KEY (workspace_id, tag_id)
    REFERENCES public.tags (workspace_id, id) ON DELETE CASCADE
);

ALTER TABLE public.lead_tags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.lead_tags FROM PUBLIC, anon, authenticated;

