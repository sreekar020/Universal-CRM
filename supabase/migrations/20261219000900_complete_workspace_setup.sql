-- First workspace only. The client cannot specify a user, workspace ID or role.
CREATE FUNCTION public.complete_workspace_setup(
  p_niche text, p_name text, p_email text, p_phone text, p_address text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  workspace uuid;
  niche public.business_niches%ROWTYPE;
BEGIN
  IF actor IS NULL OR COALESCE((auth.jwt()->>'is_anonymous')::boolean, false) THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  -- Serialize double taps and concurrent attempts from different devices.
  PERFORM pg_advisory_xact_lock(hashtextextended('onboarding:' || actor::text, 0));
  SELECT workspace_id INTO workspace FROM public.workspace_members
    WHERE user_id = actor AND status = 'active' ORDER BY workspace_id LIMIT 1;
  IF FOUND THEN RETURN workspace; END IF;

  SELECT * INTO niche FROM public.business_niches WHERE id = p_niche AND is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid business type' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.workspaces (name, niche_id, email, phone, address, created_by)
  VALUES (btrim(p_name), niche.id, btrim(p_email), btrim(p_phone), nullif(btrim(p_address), ''), actor)
  RETURNING id INTO workspace;

  INSERT INTO public.workspace_members (workspace_id, user_id, role, status, joined_at)
  VALUES (workspace, actor, 'owner', 'active', now());

  INSERT INTO public.pipeline_stages (workspace_id, stage_key, label, position, is_won_stage)
  SELECT workspace, item->>'key', item->>'label', (item->>'position')::integer,
         coalesce((item->>'is_won_stage')::boolean, false)
  FROM jsonb_array_elements(niche.default_pipeline_stages) AS item;

  INSERT INTO public.custom_field_definitions
    (workspace_id, field_key, label, field_type, is_required, is_sensitive, options, position)
  SELECT workspace, item->>'key', item->>'label', (item->>'type')::public.custom_field_type,
         coalesce((item->>'required')::boolean, false), coalesce((item->>'is_sensitive')::boolean, false),
         coalesce(item->'options', '[]'::jsonb), (item->>'position')::integer
  FROM jsonb_array_elements(niche.default_custom_fields) AS item;

  RETURN workspace;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_workspace_setup(text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_workspace_setup(text,text,text,text,text) TO authenticated;

