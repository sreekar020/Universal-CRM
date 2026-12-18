-- =============================================================================
-- Sprint 2.2 — Repeatable PostgreSQL RLS & Constraint Security Test Suite
-- File: supabase/tests/rls_security_test.sql
--
-- Runs ALL 20 security/integrity tests inside a single BEGIN ... ROLLBACK
-- transaction so ZERO test fixtures persist afterward.
--
-- How to run against an isolated local Supabase DB (once Docker is running):
--   npx supabase start
--   npx supabase db reset
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/rls_security_test.sql
--
-- IMPORTANT:
--   - Uses REAL SET LOCAL ROLE authenticated / anon and request.jwt.claims
--     so RLS and column-level privileges are truly enforced.
--   - DO NOT treat postgres/service_role queries as proof that RLS works.
--   - DO NOT run against production data.
-- =============================================================================

BEGIN;

-- ── Test Fixture Setup (as postgres, inside transaction) ──────────────────────
INSERT INTO auth.users (id, email, raw_user_meta_data, aud, role)
VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.local',  '{"full_name":"Owner A"}',  'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'closer-a@test.local', '{"full_name":"Closer A"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'caller-a@test.local', '{"full_name":"Caller A"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.local',  '{"full_name":"Owner B"}',  'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

-- Workspaces A (real-estate) & B (gym-fitness)
INSERT INTO public.workspaces (id, name, niche_id, email, phone, created_by)
VALUES
  ('10000000-0000-0000-0000-00000000000a', 'Workspace A', 'real-estate', 'a@test.local', '+919800000001', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-00000000000b', 'Workspace B', 'gym-fitness', 'b@test.local', '+919800000002', '00000000-0000-0000-0000-0000000000b1');

INSERT INTO public.workspace_members (workspace_id, user_id, role, status, joined_at)
VALUES
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner',  'active', now()),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', 'closer', 'active', now()),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a3', 'caller', 'active', now()),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'owner',  'active', now());

-- Stages
INSERT INTO public.pipeline_stages (id, workspace_id, stage_key, label, position)
VALUES
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'inquiry', 'Inquiry', 1),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'offer',   'Offer',   2),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'enquiry', 'Enquiry', 1);

-- Custom fields (Workspace A has required/typed/select fields for Test 17)
INSERT INTO public.custom_field_definitions (workspace_id, field_key, label, field_type, is_required, is_sensitive, options, position)
VALUES
  ('10000000-0000-0000-0000-00000000000a', 'property_type', 'Property Type', 'select', true, false, '["2BHK","3BHK","Villa"]', 1),
  ('10000000-0000-0000-0000-00000000000a', 'budget', 'Budget', 'currency', false, false, '[]', 2),
  ('10000000-0000-0000-0000-00000000000b', 'health_conditions', 'Health Conditions', 'textarea', false, true, '[]', 1);

-- Leads (A1 assigned to caller, A2 unassigned created by owner, B1 in Workspace B)
INSERT INTO public.leads (id, workspace_id, name, phone, source, pipeline_stage_id, assigned_to, created_by, estimated_value, custom_fields)
VALUES
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Caller Lead', '+919811111111', 'website', '20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a1', 8500000.00, '{"property_type":"2BHK"}'),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 'Owner Only Lead', '+919822222222', 'referral', '20000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 9200000.00, '{"property_type":"3BHK"}'),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'WS B Lead', '+919833333333', 'other', '20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 50000.00, '{}');

-- Tags & contacts & documents & audit log
INSERT INTO public.tags (id, workspace_id, name, color)
VALUES
  ('40000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Hot', '#C66A4A'),
  ('40000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'VIP', '#244238');

INSERT INTO public.contacts (id, workspace_id, name, phone, created_by)
VALUES
  ('50000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'Contact A', '+919844444444', '00000000-0000-0000-0000-0000000000a1'),
  ('50000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', 'Contact B', '+919855555555', '00000000-0000-0000-0000-0000000000b1');

INSERT INTO public.documents (id, workspace_id, type, document_number, contact_id, status, subtotal, total, created_by)
VALUES
  ('60000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 'invoice', 'INV-0001', '50000000-0000-0000-0000-0000000000a1', 'sent', 100000.00, 100000.00, '00000000-0000-0000-0000-0000000000a1');

INSERT INTO public.audit_logs (id, workspace_id, actor_id, action, entity_type, entity_id)
VALUES
  ('70000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'workspace.created', 'workspace', '10000000-0000-0000-0000-00000000000a');

-- Helper DO block checks
-- Test 20: All 4 niche templates present and accurate
DO $$
DECLARE v_count int;
BEGIN
  SELECT count(*) INTO v_count FROM public.business_niches WHERE id IN ('real-estate','marketing-agency','gym-fitness','travel-tours');
  IF v_count <> 4 THEN RAISE EXCEPTION 'TEST 20 FAIL: expected 4 niches, got %', v_count; END IF;
  RAISE NOTICE 'TEST 20 PASS: all 4 niche templates present';
END $$;

-- Test 6: Cross-workspace FK rejected
DO $$
BEGIN
  BEGIN
    INSERT INTO public.lead_tags (workspace_id, lead_id, tag_id)
    VALUES ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000b1');
    RAISE EXCEPTION 'TEST 6 FAIL: cross-workspace lead_tag allowed';
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'TEST 6 PASS: cross-workspace FK rejected';
  END;
END $$;

-- Test 12: Final active owner cannot be removed
DO $$
BEGIN
  BEGIN
    DELETE FROM public.workspace_members
    WHERE workspace_id = '10000000-0000-0000-0000-00000000000a'
      AND user_id = '00000000-0000-0000-0000-0000000000a1';
    RAISE EXCEPTION 'TEST 12 FAIL: final owner deleted';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'TEST 12 PASS: final active owner deletion blocked';
  END;
END $$;

-- Test 16: Duplicate memberships and tags rejected
DO $$
BEGIN
  BEGIN
    INSERT INTO public.workspace_members (workspace_id, user_id, role)
    VALUES ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', 'caller');
    RAISE EXCEPTION 'TEST 16a FAIL: duplicate membership allowed';
  EXCEPTION WHEN unique_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.tags (workspace_id, name)
    VALUES ('10000000-0000-0000-0000-00000000000a', '  hot  ');
    RAISE EXCEPTION 'TEST 16b FAIL: duplicate normalized tag allowed';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  RAISE NOTICE 'TEST 16 PASS: duplicate memberships and normalized tags rejected';
END $$;

-- Test 17: Invalid custom field values rejected
DO $$
BEGIN
  BEGIN
    INSERT INTO public.leads (workspace_id, name, phone, pipeline_stage_id, created_by, custom_fields)
    VALUES ('10000000-0000-0000-0000-00000000000a', 'Bad Option', '+919866666666', '20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '{"property_type":"Penthouse"}');
    RAISE EXCEPTION 'TEST 17a FAIL: invalid select option accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;

  BEGIN
    INSERT INTO public.leads (workspace_id, name, phone, pipeline_stage_id, created_by, custom_fields)
    VALUES ('10000000-0000-0000-0000-00000000000a', 'Missing Req', '+919866666667', '20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '{}');
    RAISE EXCEPTION 'TEST 17b FAIL: missing required custom field accepted';
  EXCEPTION WHEN not_null_violation THEN NULL; END;
  RAISE NOTICE 'TEST 17 PASS: invalid/missing custom fields rejected';
END $$;

-- Test 18 & 19: Invalid monetary values and required fields rejected
DO $$
BEGIN
  BEGIN
    INSERT INTO public.leads (workspace_id, name, phone, pipeline_stage_id, created_by, estimated_value, custom_fields)
    VALUES ('10000000-0000-0000-0000-00000000000a', 'Neg Val', '+919866666668', '20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', -100, '{"property_type":"2BHK"}');
    RAISE EXCEPTION 'TEST 18 FAIL: negative estimated_value accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;

  BEGIN
    INSERT INTO public.documents (workspace_id, type, subtotal, discount, total, created_by)
    VALUES ('10000000-0000-0000-0000-00000000000a', 'quote', 100, 150, 0, '00000000-0000-0000-0000-0000000000a1');
    RAISE EXCEPTION 'TEST 19 FAIL: discount > subtotal accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  RAISE NOTICE 'TEST 18 & 19 PASS: negative money and invalid doc constraints rejected';
END $$;

-- Test 13: Anonymous user blocked
SET LOCAL ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.leads;
    RAISE EXCEPTION 'TEST 13 FAIL: anon read leads';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'TEST 13 PASS: anon denied access to private CRM data';
  END;
END $$;

-- Switch to Workspace A OWNER (Tests 1, 2, 3, 4, 5, 15)
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
DO $$
DECLARE v_count int;
BEGIN
  SELECT count(*) INTO v_count FROM public.leads WHERE workspace_id = '10000000-0000-0000-0000-00000000000a';
  IF v_count <> 2 THEN RAISE EXCEPTION 'TEST 1 FAIL: owner A expected 2 leads, got %', v_count; END IF;

  SELECT count(*) INTO v_count FROM public.leads WHERE workspace_id = '10000000-0000-0000-0000-00000000000b';
  IF v_count <> 0 THEN RAISE EXCEPTION 'TEST 2 FAIL: owner A saw Workspace B leads'; END IF;

  BEGIN
    INSERT INTO public.leads (workspace_id, name, phone, pipeline_stage_id, created_by, custom_fields)
    VALUES ('10000000-0000-0000-0000-00000000000b', 'Cross Insert', '+919877777777', '20000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '{}');
    RAISE EXCEPTION 'TEST 3 FAIL: owner A inserted into Workspace B';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  UPDATE public.leads SET name = 'Tampered B' WHERE id = '30000000-0000-0000-0000-0000000000b1';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'TEST 4 FAIL: owner A updated Workspace B lead'; END IF;

  DELETE FROM public.leads WHERE id = '30000000-0000-0000-0000-0000000000b1';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'TEST 5 FAIL: owner A deleted Workspace B lead'; END IF;

  BEGIN
    UPDATE public.audit_logs SET action = 'tampered' WHERE id = '70000000-0000-0000-0000-0000000000a1';
    RAISE EXCEPTION 'TEST 15 FAIL: owner modified audit_logs';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  -- Finalized document & line item protection
  BEGIN
    UPDATE public.documents SET total = 999 WHERE id = '60000000-0000-0000-0000-0000000000a1';
    RAISE EXCEPTION 'DOC IMMUTABLE FAIL: owner modified sent document total';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  BEGIN
    INSERT INTO public.document_line_items (workspace_id, document_id, description, quantity, unit_price, position)
    VALUES ('10000000-0000-0000-0000-00000000000a', '60000000-0000-0000-0000-0000000000a1', 'Injected', 1, 50, 1);
    RAISE EXCEPTION 'DOC ITEM FAIL: owner added line item to sent document';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  DELETE FROM public.documents WHERE id = '60000000-0000-0000-0000-0000000000a1';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'DOC DELETE FAIL: owner deleted sent document'; END IF;

  BEGIN
    PERFORM token_hash FROM public.team_invitations;
    RAISE EXCEPTION 'TOKEN HASH FAIL: authenticated read team_invitations.token_hash';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  SELECT count(*) INTO v_count FROM public.lead_financials WHERE workspace_id = '10000000-0000-0000-0000-00000000000a';
  IF v_count <> 2 THEN RAISE EXCEPTION 'OWNER FINANCIAL FAIL: expected 2 rows in lead_financials, got %', v_count; END IF;

  SELECT count(*) INTO v_count FROM public.lead_financials WHERE workspace_id = '10000000-0000-0000-0000-00000000000b';
  IF v_count <> 0 THEN RAISE EXCEPTION 'FINANCIAL LEAK FAIL: owner A saw WS B financials'; END IF;

  RAISE NOTICE 'TESTS 1-5, 15, DOC IMMUTABILITY & TOKEN_HASH PASS';
END $$;

-- Switch to Workspace A CLOSER (Test 10)
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
DO $$
DECLARE v_count int;
BEGIN
  UPDATE public.workspace_members SET role = 'owner'
  WHERE workspace_id = '10000000-0000-0000-0000-00000000000a'
    AND user_id = '00000000-0000-0000-0000-0000000000a2';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'TEST 10/11 FAIL: closer promoted self to owner'; END IF;

  RAISE NOTICE 'TEST 10 PASS: closer cannot manage workspace roles or promote self';
END $$;

-- Switch to Workspace A CALLER (Tests 7, 8, 9, 11, 14)
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);
DO $$
DECLARE v_count int;
BEGIN
  SELECT count(*) INTO v_count FROM public.leads;
  IF v_count <> 1 THEN RAISE EXCEPTION 'TEST 7 FAIL: caller expected 1 assigned lead, got %', v_count; END IF;

  BEGIN
    PERFORM estimated_value FROM public.leads;
    RAISE EXCEPTION 'TEST 8a FAIL: caller directly read leads.estimated_value';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  SELECT count(*) INTO v_count FROM public.lead_financials;
  IF v_count <> 0 THEN RAISE EXCEPTION 'TEST 8b FAIL: caller saw lead_financials rows'; END IF;

  SELECT count(*) INTO v_count FROM public.documents;
  IF v_count <> 0 THEN RAISE EXCEPTION 'TEST 8c FAIL: caller saw documents rows'; END IF;

  BEGIN
    UPDATE public.leads SET assigned_to = '00000000-0000-0000-0000-0000000000a2'
    WHERE id = '30000000-0000-0000-0000-0000000000a1';
    RAISE EXCEPTION 'TEST 9 FAIL: caller reassigned lead';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  UPDATE public.workspace_members SET role = 'owner'
  WHERE workspace_id = '10000000-0000-0000-0000-00000000000a'
    AND user_id = '00000000-0000-0000-0000-0000000000a3';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN RAISE EXCEPTION 'TEST 11 FAIL: caller promoted self'; END IF;

  BEGIN
    INSERT INTO public.lead_activities (workspace_id, lead_id, actor_id, type, title)
    VALUES ('10000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'note', 'Forged');
    RAISE EXCEPTION 'TEST 14 FAIL: caller forged activity actor_id';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  RAISE NOTICE 'TESTS 7, 8, 9, 11, 14 PASS (Caller strictly scoped)';
END $$;

ROLLBACK;

