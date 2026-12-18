-- =============================================================================
-- Migration 03: Business niche configuration tables (3 tables)
--   6. business_niches
--   7. pipeline_stages
--   8. custom_field_definitions
-- =============================================================================

-- Validate template JSONB structure for business_niches.default_pipeline_stages
CREATE OR REPLACE FUNCTION public.is_valid_stage_templates(p_stages jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
BEGIN
  IF p_stages IS NULL OR jsonb_typeof(p_stages) <> 'array' OR jsonb_array_length(p_stages) = 0 THEN
    RETURN false;
  END IF;

  FOR v_item IN SELECT jsonb_array_elements(p_stages)
  LOOP
    IF jsonb_typeof(v_item) <> 'object'
       OR NOT (v_item ? 'key')
       OR NOT (v_item ? 'label')
       OR NOT (v_item ? 'position')
       OR jsonb_typeof(v_item -> 'key') <> 'string'
       OR jsonb_typeof(v_item -> 'label') <> 'string'
       OR jsonb_typeof(v_item -> 'position') <> 'number' THEN
      RETURN false;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_stage_templates(jsonb) FROM PUBLIC, anon, authenticated;

-- Validate template JSONB structure for business_niches.default_custom_fields
CREATE OR REPLACE FUNCTION public.is_valid_custom_field_templates(p_fields jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_type text;
BEGIN
  IF p_fields IS NULL OR jsonb_typeof(p_fields) <> 'array' THEN
    RETURN false;
  END IF;

  FOR v_item IN SELECT jsonb_array_elements(p_fields)
  LOOP
    IF jsonb_typeof(v_item) <> 'object'
       OR NOT (v_item ? 'key')
       OR NOT (v_item ? 'label')
       OR NOT (v_item ? 'type')
       OR NOT (v_item ? 'required')
       OR NOT (v_item ? 'position')
       OR jsonb_typeof(v_item -> 'key') <> 'string'
       OR jsonb_typeof(v_item -> 'label') <> 'string'
       OR jsonb_typeof(v_item -> 'type') <> 'string'
       OR jsonb_typeof(v_item -> 'required') <> 'boolean'
       OR jsonb_typeof(v_item -> 'position') <> 'number' THEN
      RETURN false;
    END IF;

    v_type := v_item ->> 'type';
    IF v_type NOT IN ('text', 'number', 'currency', 'date', 'select', 'boolean', 'textarea') THEN
      RETURN false;
    END IF;

    IF (v_item ? 'options') AND jsonb_typeof(v_item -> 'options') <> 'array' THEN
      RETURN false;
    END IF;
  END LOOP;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_custom_field_templates(jsonb) FROM PUBLIC, anon, authenticated;

-- 6. business_niches (system reference templates; exactly 4 seeded in Migration 08)
CREATE TABLE public.business_niches (
  id text PRIMARY KEY CHECK (id IN ('real-estate', 'marketing-agency', 'gym-fitness', 'travel-tours')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 80),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 2 AND 240),
  pipeline_label text NOT NULL CHECK (char_length(btrim(pipeline_label)) BETWEEN 2 AND 80),
  default_pipeline_stages jsonb NOT NULL CHECK (public.is_valid_stage_templates(default_pipeline_stages)),
  default_custom_fields jsonb NOT NULL CHECK (public.is_valid_custom_field_templates(default_custom_fields)),
  sort_order integer NOT NULL CHECK (sort_order > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.business_niches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.business_niches FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_business_niches_updated_at
  BEFORE UPDATE ON public.business_niches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Attach deferred FK from workspaces.niche_id -> business_niches.id
ALTER TABLE public.workspaces
  ADD CONSTRAINT fk_workspaces_niche
  FOREIGN KEY (niche_id) REFERENCES public.business_niches(id) ON DELETE RESTRICT;

-- 7. pipeline_stages (workspace-scoped copy of niche template; managed in Sprint 2.4+)
CREATE TABLE public.pipeline_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  stage_key text NOT NULL CHECK (stage_key ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 80),
  position integer NOT NULL CHECK (position > 0),
  color text CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$'),
  is_active boolean NOT NULL DEFAULT true,
  is_won_stage boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_pipeline_stages_ws_key UNIQUE (workspace_id, stage_key),
  CONSTRAINT uq_pipeline_stages_ws_id UNIQUE (workspace_id, id)
);

ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.pipeline_stages FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_pipeline_stages_updated_at
  BEFORE UPDATE ON public.pipeline_stages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. custom_field_definitions (workspace-scoped custom field schema)
CREATE TABLE public.custom_field_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  field_key text NOT NULL CHECK (field_key ~ '^[a-z][a-z0-9_]{0,62}$'),
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 80),
  field_type public.custom_field_type NOT NULL,
  is_required boolean NOT NULL DEFAULT false,
  is_sensitive boolean NOT NULL DEFAULT false,
  options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array'),
  position integer NOT NULL CHECK (position > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_custom_fields_ws_key UNIQUE (workspace_id, field_key),
  CONSTRAINT chk_select_has_options CHECK (
    field_type <> 'select' OR jsonb_array_length(options) > 0
  )
);

ALTER TABLE public.custom_field_definitions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.custom_field_definitions FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_custom_field_definitions_updated_at
  BEFORE UPDATE ON public.custom_field_definitions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

