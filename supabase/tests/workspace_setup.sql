-- Local only. Exercise all four templates with independent authenticated users.
BEGIN;
DO $$
BEGIN
  IF has_function_privilege('anon','public.complete_workspace_setup(text,text,text,text,text)','execute') THEN
    RAISE EXCEPTION 'Anonymous setup permission';
  END IF;
  INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
    SELECT gen_random_uuid(),id || '@setup.test', '{}','authenticated','authenticated'
    FROM public.business_niches WHERE is_active;
END $$;

CREATE TEMP TABLE setup_accounts AS
SELECT u.id AS actor, n.* FROM auth.users u JOIN public.business_niches n ON u.email=n.id || '@setup.test';
GRANT SELECT ON setup_accounts TO authenticated;
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  template record;
  saved uuid;
  tested integer := 0;
BEGIN
  FOR template IN SELECT * FROM setup_accounts LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',template.actor,'role','authenticated')::text,true);
    saved := public.complete_workspace_setup(template.id,'Sample','sample@example.test','12345678','');
    IF (SELECT count(*) FROM public.workspaces) <> 1
       OR NOT EXISTS (SELECT 1 FROM public.workspace_members WHERE workspace_id=saved AND user_id=template.actor AND role='owner' AND status='active')
       OR (SELECT count(*) FROM public.pipeline_stages WHERE workspace_id=saved) <> jsonb_array_length(template.default_pipeline_stages)
       OR (SELECT count(*) FROM public.custom_field_definitions WHERE workspace_id=saved) <> jsonb_array_length(template.default_custom_fields)
    THEN RAISE EXCEPTION 'Setup failed for %',template.id; END IF;
    tested := tested+1;
  END LOOP;
  IF tested <> 4 THEN RAISE EXCEPTION 'Expected four niches'; END IF;
  RAISE NOTICE 'PASS four isolated workspaces and templates';
END $$;
ROLLBACK;
