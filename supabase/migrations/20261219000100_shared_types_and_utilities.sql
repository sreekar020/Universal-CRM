-- =============================================================================
-- Migration 01: Shared types, enums, and reusable utility trigger functions
-- Sprint 2.2 — UnivCRM (PostgreSQL 17 / Supabase)
-- =============================================================================

-- Role & membership enums
CREATE TYPE public.workspace_role AS ENUM ('owner', 'closer', 'caller');
CREATE TYPE public.membership_status AS ENUM ('active', 'inactive', 'suspended');
CREATE TYPE public.invitation_status AS ENUM (
  'pending',
  'accepted',
  'declined',
  'revoked',
  'expired'
);

-- Niche configuration enums
CREATE TYPE public.custom_field_type AS ENUM (
  'text',
  'number',
  'currency',
  'date',
  'select',
  'boolean',
  'textarea'
);

-- CRM enums (aligned with src/types/models.ts)
CREATE TYPE public.lead_source AS ENUM (
  'website',
  'referral',
  'social-media',
  'walk-in',
  'phone-call',
  'email',
  'other'
);
CREATE TYPE public.lead_priority AS ENUM ('low', 'medium', 'high', 'hot');
CREATE TYPE public.lead_status AS ENUM ('open', 'won', 'lost', 'archived');
CREATE TYPE public.activity_type AS ENUM (
  'note',
  'call',
  'email',
  'stage-change',
  'follow-up',
  'task-completed'
);

-- Business operation enums (aligned with src/types/models.ts)
-- Note: task overdue status is computed dynamically from due_at and status.
CREATE TYPE public.task_status AS ENUM ('pending', 'completed', 'cancelled');
CREATE TYPE public.task_priority AS ENUM ('low', 'medium', 'high');
CREATE TYPE public.document_type AS ENUM ('quote', 'invoice');
CREATE TYPE public.document_status AS ENUM ('draft', 'sent', 'accepted', 'paid', 'void');
CREATE TYPE public.notification_type AS ENUM ('lead', 'reminder', 'team', 'system');

-- Reusable updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

-- Helper: validate ISO-8601 date strings (YYYY-MM-DD or full timestamp)
CREATE OR REPLACE FUNCTION public.is_valid_iso_date(p_value text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF p_value IS NULL OR btrim(p_value) = '' THEN
    RETURN false;
  END IF;
  PERFORM p_value::date;
  RETURN true;
EXCEPTION WHEN others THEN
  BEGIN
    PERFORM p_value::timestamptz;
    RETURN true;
  EXCEPTION WHEN others THEN
    RETURN false;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_iso_date(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_valid_iso_date(text) TO authenticated;

