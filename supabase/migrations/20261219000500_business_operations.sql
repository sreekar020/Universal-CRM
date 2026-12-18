-- =============================================================================
-- Migration 05: Business operation tables (6 tables)
--   15. tasks
--   16. documents
--   17. document_line_items
--   18. document_sequences
--   19. notifications
--   20. audit_logs
-- Monetary values strictly use NUMERIC(14,2) — never floating-point.
-- Financial records and audit logs prohibit unintended cascading deletion.
-- =============================================================================

-- 15. tasks
-- Overdue status is computed dynamically from due_at and status (never stored stale).
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  assigned_to uuid,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  lead_id uuid,
  contact_id uuid,
  priority public.task_priority NOT NULL DEFAULT 'medium',
  status public.task_status NOT NULL DEFAULT 'pending',
  due_at timestamptz NOT NULL,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_task_completed_ts CHECK (
    (status = 'completed' AND completed_at IS NOT NULL)
    OR (status <> 'completed' AND completed_at IS NULL)
  ),
  CONSTRAINT fk_tasks_assignee_same_ws
    FOREIGN KEY (workspace_id, assigned_to)
    REFERENCES public.workspace_members (workspace_id, user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_tasks_lead_same_ws
    FOREIGN KEY (workspace_id, lead_id)
    REFERENCES public.leads (workspace_id, id) ON DELETE SET NULL (lead_id),
  CONSTRAINT fk_tasks_contact_same_ws
    FOREIGN KEY (workspace_id, contact_id)
    REFERENCES public.contacts (workspace_id, id) ON DELETE SET NULL (contact_id)
);

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tasks FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_task_integrity()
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
      RAISE EXCEPTION 'Immutable task columns cannot be changed' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Auto-manage completed_at to keep constraint consistent
  IF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
    NEW.completed_at := timezone('utc', now());
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_at := NULL;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    SELECT wm.role INTO v_role
    FROM public.workspace_members wm
    WHERE wm.workspace_id = NEW.workspace_id
      AND wm.user_id = auth.uid()
      AND wm.status = 'active';

    IF v_role = 'caller' AND TG_OP = 'UPDATE' AND NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
      RAISE EXCEPTION 'Callers cannot reassign tasks to other members' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_task_integrity() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_tasks_integrity
  BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.guard_task_integrity();

-- 16. documents (quotations and invoices; financial protection enforced)
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  type public.document_type NOT NULL,
  document_number text CHECK (document_number IS NULL OR char_length(btrim(document_number)) BETWEEN 1 AND 50),
  lead_id uuid,
  contact_id uuid,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(customer_snapshot) = 'object'),
  business_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(business_snapshot) = 'object'),
  currency text NOT NULL DEFAULT 'INR' CHECK (currency ~ '^[A-Z]{3}$'),
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  status public.document_status NOT NULL DEFAULT 'draft',
  subtotal numeric(14, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax_percent numeric(5, 2) NOT NULL DEFAULT 0 CHECK (tax_percent >= 0 AND tax_percent <= 100),
  tax_amount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total numeric(14, 2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  pdf_storage_path text CHECK (pdf_storage_path IS NULL OR char_length(pdf_storage_path) <= 1024),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_documents_ws_id UNIQUE (workspace_id, id),
  CONSTRAINT chk_document_dates CHECK (due_date IS NULL OR due_date >= issue_date),
  CONSTRAINT chk_document_discount CHECK (discount <= subtotal),
  CONSTRAINT fk_documents_lead_same_ws
    FOREIGN KEY (workspace_id, lead_id)
    REFERENCES public.leads (workspace_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_documents_contact_same_ws
    FOREIGN KEY (workspace_id, contact_id)
    REFERENCES public.contacts (workspace_id, id) ON DELETE RESTRICT
);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.documents FROM PUBLIC, anon, authenticated;

CREATE UNIQUE INDEX uq_documents_ws_number
  ON public.documents (workspace_id, document_number)
  WHERE document_number IS NOT NULL;

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Protect issued/finalized documents from modification or deletion
CREATE OR REPLACE FUNCTION public.guard_document_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Issued or finalized documents cannot be deleted' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Immutable document columns cannot be changed' USING ERRCODE = '42501';
    END IF;

    IF OLD.status <> 'draft' THEN
      -- Allow only safe forward lifecycle transitions; freeze all financial/content columns
      IF NEW.type IS DISTINCT FROM OLD.type
         OR NEW.document_number IS DISTINCT FROM OLD.document_number
         OR NEW.lead_id IS DISTINCT FROM OLD.lead_id
         OR NEW.contact_id IS DISTINCT FROM OLD.contact_id
         OR NEW.customer_snapshot IS DISTINCT FROM OLD.customer_snapshot
         OR NEW.business_snapshot IS DISTINCT FROM OLD.business_snapshot
         OR NEW.currency IS DISTINCT FROM OLD.currency
         OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
         OR NEW.due_date IS DISTINCT FROM OLD.due_date
         OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
         OR NEW.discount IS DISTINCT FROM OLD.discount
         OR NEW.tax_percent IS DISTINCT FROM OLD.tax_percent
         OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
         OR NEW.total IS DISTINCT FROM OLD.total THEN
        RAISE EXCEPTION 'Issued or finalized document amounts and details cannot be modified'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF OLD.status = 'sent' AND NEW.status IN ('accepted', 'paid', 'void') THEN
          NULL;
        ELSIF OLD.status = 'accepted' AND NEW.status IN ('paid', 'void') THEN
          NULL;
        ELSE
          RAISE EXCEPTION 'Invalid document status transition from % to %', OLD.status, NEW.status
            USING ERRCODE = '23514';
        END IF;
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_document_immutability() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_documents_immutability
  BEFORE UPDATE OR DELETE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.guard_document_immutability();

-- 17. document_line_items
CREATE TABLE public.document_line_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  document_id uuid NOT NULL,
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 300),
  quantity numeric(12, 3) NOT NULL CHECK (quantity > 0),
  unit_price numeric(14, 2) NOT NULL CHECK (unit_price >= 0),
  tax_percent numeric(5, 2) NOT NULL DEFAULT 0 CHECK (tax_percent >= 0 AND tax_percent <= 100),
  discount numeric(14, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  position integer NOT NULL CHECK (position > 0),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT fk_doc_items_document_same_ws
    FOREIGN KEY (workspace_id, document_id)
    REFERENCES public.documents (workspace_id, id) ON DELETE RESTRICT
);

ALTER TABLE public.document_line_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.document_line_items FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_document_line_items_updated_at
  BEFORE UPDATE ON public.document_line_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent editing line items belonging to non-draft documents
CREATE OR REPLACE FUNCTION public.guard_document_line_item_parent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_doc_id uuid;
  v_status public.document_status;
BEGIN
  v_doc_id := COALESCE(NEW.document_id, OLD.document_id);
  SELECT status INTO v_status FROM public.documents WHERE id = v_doc_id;

  IF v_status IS NULL OR v_status <> 'draft' THEN
    RAISE EXCEPTION 'Line items can only be changed on draft documents' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' AND (
    NEW.document_id IS DISTINCT FROM OLD.document_id
    OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
  ) THEN
    RAISE EXCEPTION 'Immutable line item references cannot be changed' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.guard_document_line_item_parent() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_document_line_items_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.document_line_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_document_line_item_parent();

-- 18. document_sequences (atomic numbering RPC deferred to Sprint 2.9)
CREATE TABLE public.document_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  document_type public.document_type NOT NULL,
  period_key text NOT NULL DEFAULT 'global' CHECK (period_key ~ '^[A-Za-z0-9-]{2,20}$'),
  prefix text NOT NULL CHECK (char_length(btrim(prefix)) BETWEEN 1 AND 12),
  next_number bigint NOT NULL DEFAULT 1 CHECK (next_number >= 1),
  padding integer NOT NULL DEFAULT 4 CHECK (padding BETWEEN 1 AND 10),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_doc_sequences_ws_type_period UNIQUE (workspace_id, document_type, period_key)
);

ALTER TABLE public.document_sequences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.document_sequences FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_document_sequences_updated_at
  BEFORE UPDATE ON public.document_sequences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 19. notifications (clients may only read own & update read_at; no arbitrary inserts)
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type public.notification_type NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 1000),
  related_entity_type text CHECK (
    related_entity_type IS NULL OR related_entity_type IN ('lead', 'contact', 'task', 'document', 'team', 'workspace')
  ),
  related_entity_id uuid,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notifications FROM PUBLIC, anon, authenticated;

-- 20. audit_logs (strictly append-only; no sensitive health data, passwords, or tokens)
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (char_length(btrim(action)) BETWEEN 2 AND 80),
  entity_type text NOT NULL CHECK (char_length(btrim(entity_type)) BETWEEN 2 AND 60),
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_audit_log_append_only()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs records are strictly append-only' USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.guard_audit_log_append_only() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.guard_audit_log_append_only();

