-- =============================================================================
-- Migration 02: Identity and workspace tables (5 tables)
--   1. profiles
--   2. workspaces
--   3. workspace_members
--   4. team_invitations
--   5. user_preferences
-- Note: business_niches FK on workspaces is added in Migration 03.
-- All tables enable RLS and revoke PUBLIC/anon/authenticated immediately.
-- =============================================================================

-- 1. profiles (references auth.users; NEVER stores passwords or roles)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 80),
  phone text CHECK (phone IS NULL OR char_length(btrim(phone)) BETWEEN 6 AND 20),
  avatar_url text CHECK (avatar_url IS NULL OR char_length(avatar_url) <= 2048),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent profile ID tampering
CREATE OR REPLACE FUNCTION public.guard_profile_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'profiles.id cannot be changed';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'profiles.created_at cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_profile_immutable() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_profiles_immutable
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_immutable();

-- 2. workspaces
CREATE TABLE public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  niche_id text NOT NULL,
  email text NOT NULL CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(email) <= 254),
  phone text NOT NULL CHECK (char_length(btrim(phone)) BETWEEN 6 AND 20),
  address text CHECK (address IS NULL OR char_length(address) <= 300),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  timezone text NOT NULL DEFAULT 'Asia/Kolkata' CHECK (char_length(btrim(timezone)) BETWEEN 1 AND 64),
  logo_url text CHECK (logo_url IS NULL OR char_length(logo_url) <= 2048),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workspaces FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_workspaces_updated_at
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_workspace_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'workspaces.id cannot be changed';
  END IF;
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'workspaces.created_by cannot be changed';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'workspaces.created_at cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_workspace_immutable() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_workspaces_immutable
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.guard_workspace_immutable();

-- 3. workspace_members
CREATE TABLE public.workspace_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role public.workspace_role NOT NULL DEFAULT 'caller',
  status public.membership_status NOT NULL DEFAULT 'active',
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_workspace_members_ws_user UNIQUE (workspace_id, user_id)
);

ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.workspace_members FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_workspace_members_updated_at
  BEFORE UPDATE ON public.workspace_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent unauthorized column changes & protect the final active owner
CREATE OR REPLACE FUNCTION public.guard_workspace_member_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_active_owners integer;
  v_actor_is_owner boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Immutable workspace_members identity columns cannot be changed';
    END IF;

    -- For authenticated client sessions, enforce owner privilege for role/status edits
    IF auth.uid() IS NOT NULL AND (
      NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status
    ) THEN
      SELECT EXISTS (
        SELECT 1 FROM public.workspace_members wm
        WHERE wm.workspace_id = OLD.workspace_id
          AND wm.user_id = auth.uid()
          AND wm.role = 'owner'
          AND wm.status = 'active'
      ) INTO v_actor_is_owner;

      IF NOT v_actor_is_owner THEN
        RAISE EXCEPTION 'Only an active workspace owner can change member roles or status'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    -- Serialize concurrent owner membership changes per workspace to prevent
    -- two co-owners from simultaneously leaving zero active owners.
    IF OLD.role = 'owner' AND OLD.status = 'active'
       AND (NEW.role <> 'owner' OR NEW.status <> 'active') THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('ws_owner:' || OLD.workspace_id::text, 0));

      SELECT count(*) INTO v_active_owners
      FROM public.workspace_members wm
      WHERE wm.workspace_id = OLD.workspace_id
        AND wm.role = 'owner'
        AND wm.status = 'active'
        AND wm.id <> OLD.id;

      IF v_active_owners = 0 THEN
        RAISE EXCEPTION 'Cannot demote or deactivate the final active workspace owner'
          USING ERRCODE = '23514';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'owner' AND OLD.status = 'active' THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('ws_owner:' || OLD.workspace_id::text, 0));

      SELECT count(*) INTO v_active_owners
      FROM public.workspace_members wm
      WHERE wm.workspace_id = OLD.workspace_id
        AND wm.role = 'owner'
        AND wm.status = 'active'
        AND wm.id <> OLD.id;

      IF v_active_owners = 0 THEN
        RAISE EXCEPTION 'Cannot remove the final active workspace owner'
          USING ERRCODE = '23514';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_workspace_member_integrity() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_workspace_members_integrity
  BEFORE UPDATE OR DELETE ON public.workspace_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_workspace_member_integrity();

-- 4. team_invitations (token_hash is NEVER exposed via Data API grants)
CREATE TABLE public.team_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  invited_email text NOT NULL CHECK (invited_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' AND char_length(invited_email) <= 254),
  normalized_email text GENERATED ALWAYS AS (lower(btrim(invited_email))) STORED,
  role public.workspace_role NOT NULL CHECK (role IN ('closer', 'caller')),
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  token_hash text NOT NULL CHECK (char_length(token_hash) >= 32),
  status public.invitation_status NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_invitation_expiry CHECK (expires_at > created_at),
  CONSTRAINT chk_invitation_accepted_ts CHECK (
    (status = 'accepted' AND accepted_at IS NOT NULL)
    OR (status <> 'accepted')
  )
);

ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.team_invitations FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_team_invitations_updated_at
  BEFORE UPDATE ON public.team_invitations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent duplicate pending invitations for the same workspace + normalized email
CREATE UNIQUE INDEX uq_team_invitations_active
  ON public.team_invitations (workspace_id, normalized_email)
  WHERE status = 'pending';

-- 5. user_preferences
CREATE TABLE public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  language text NOT NULL DEFAULT 'en' CHECK (char_length(btrim(language)) BETWEEN 2 AND 10),
  push_notifications_enabled boolean NOT NULL DEFAULT true,
  email_notifications_enabled boolean NOT NULL DEFAULT true,
  follow_up_reminders_enabled boolean NOT NULL DEFAULT true,
  whatsapp_sync_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.user_preferences FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Minimal, safe auth.users trigger: creates profile + default preferences only.
-- Never reads roles, permissions, or workspace ownership from user-editable metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_full_name text;
  v_phone text;
BEGIN
  v_full_name := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
  IF v_full_name IS NULL THEN
    v_full_name := COALESCE(NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'User');
  END IF;
  v_full_name := left(v_full_name, 80);

  v_phone := NULLIF(btrim(COALESCE(NEW.phone, NEW.raw_user_meta_data ->> 'phone', '')), '');
  IF v_phone IS NOT NULL AND (char_length(v_phone) < 6 OR char_length(v_phone) > 20) THEN
    v_phone := NULL;
  END IF;

  INSERT INTO public.profiles (id, full_name, phone)
  VALUES (NEW.id, v_full_name, v_phone)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

