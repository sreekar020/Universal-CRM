import { useQuery } from '@tanstack/react-query';
import { supabase as db } from '../../lib/supabase';
import { useAppStore } from '../../store/appStore';
import type { PostgrestError } from '@supabase/supabase-js';

export { db };
const leadColumns =
  'id,name,phone,email,source,pipeline_stage_id,assigned_to,created_by,priority,status,notes,follow_up_at';
export function useWorkspace() {
  const { account, user } = useAppStore();
  const membership = account!.membership!;
  const business = membership.workspaces!;
  return {
    account: account!,
    user: user!,
    business,
    ws: business.id,
    uid: user!.id,
    role: membership.role,
    owner: membership.role === 'owner',
    financial: membership.role !== 'caller',
  };
}

export function safeMessage(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code === 'PGRST202' || code === 'PGRST205')
    return 'This feature requires the Sprint 2 database update. It is available on the local stack.';
  if (code === '42501') return 'You do not have permission to do that.';
  if (code === '23505') return 'This record already exists.';
  if (code === '23503') return 'A linked record is unavailable or still in use.';
  if (code === '23514' || code === '22023' || code === '23502' || code === '22007' || code === '22008')
    return 'Check the required fields, dates and allowed values.';
  if (code === 'PGRST116') return 'The record is unavailable. Refresh and try again.';
  if (error instanceof InputError) return error.message;
  return 'Could not complete this request. Check your connection and try again.';
}
export class InputError extends Error {}

export async function checked<T>(
  request: PromiseLike<{ data: T | null; error: PostgrestError | null }>,
) {
  const { data, error } = await request;
  if (error) throw error;
  return data as T;
}

async function pages<T>(
  get: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
  signal: AbortSignal,
) {
  const rows: T[] = [];
  while (!signal.aborted) {
    const chunk = await checked(get(rows.length, rows.length + 499));
    rows.push(...chunk);
    if (chunk.length < 500) break;
  }
  return rows;
}

const readers = {
  members: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('workspace_members')
          .select('id,user_id,role,status,profiles(full_name,phone)')
          .eq('workspace_id', ws)
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  stages: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('pipeline_stages')
          .select('id,label,position,is_won_stage,is_active,stage_key')
          .eq('workspace_id', ws)
          .order('position')
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  fields: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('custom_field_definitions')
          .select('id,label,field_key,field_type,is_required,is_sensitive,options,position')
          .eq('workspace_id', ws)
          .eq('is_active', true)
          .order('position')
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  leads: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('leads')
          .select(leadColumns)
          .eq('workspace_id', ws)
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  values: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('lead_financials')
          .select('lead_id,estimated_value')
          .eq('workspace_id', ws)
          .order('lead_id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  contacts: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('contacts')
          .select('id,name,phone,email,company,role_label,notes,location,birthday')
          .eq('workspace_id', ws)
          .is('deleted_at', null)
          .order('name')
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  links: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('lead_contacts')
          .select('lead_id,contact_id')
          .eq('workspace_id', ws)
          .order('lead_id')
          .order('contact_id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  tasks: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('tasks')
          .select('id,title,description,priority,status,assigned_to,lead_id,contact_id,due_at')
          .eq('workspace_id', ws)
          .order('due_at')
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  documents: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('documents')
          .select(
            'id,document_number,contact_id,type,status,currency,issue_date,due_date,total,discount,tax_percent,tax_amount,subtotal,customer_snapshot,business_snapshot,notes',
          )
          .eq('workspace_id', ws)
          .order('created_at', { ascending: false })
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  invitations: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('team_invitations')
          .select('id,invited_email,role,status,expires_at')
          .eq('workspace_id', ws)
          .eq('status', 'pending')
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
  alerts: (ws: string, s: AbortSignal) =>
    pages(
      (a, b) =>
        db
          .from('notifications')
          .select('id,title,message,read_at,related_entity_type,related_entity_id,created_at')
          .eq('workspace_id', ws)
          .order('created_at', { ascending: false })
          .order('id')
          .range(a, b)
          .abortSignal(s),
      s,
    ),
};
export type Rows<K extends keyof typeof readers> = Awaited<ReturnType<(typeof readers)[K]>>;
export function useRows<K extends keyof typeof readers>(name: K) {
  const { ws, uid, role, financial, owner } = useWorkspace();
  const query = useQuery<Rows<K>>({
    queryKey: ['crm', uid, ws, role, name],
    enabled: !(
      (!financial && (name === 'documents' || name === 'values')) ||
      (!owner && name === 'invitations')
    ),
    queryFn: ({ signal }) => readers[name](ws, signal) as Promise<Rows<K>>,
    staleTime: 30000,
  });
  return query.data ?? ([] as unknown as Rows<K>);
}

// Niche answers can be sensitive. Keep them out of list and dashboard queries.
export function useLead(id?: string) {
  const { ws, uid, role } = useWorkspace();
  return (
    useQuery({
      queryKey: ['crm', uid, ws, role, 'lead', id],
      enabled: !!id,
      queryFn: ({ signal }) =>
        checked(
          db
            .from('leads')
            .select(`${leadColumns},custom_fields`)
            .eq('workspace_id', ws)
            .eq('id', id!)
            .is('deleted_at', null)
            .abortSignal(signal)
            .maybeSingle(),
        ),
      gcTime: 0,
    }).data ?? undefined
  );
}

export function useHistory(lead: string) {
  const { ws, uid, role } = useWorkspace();
  return (
    useQuery({
      queryKey: ['crm', uid, ws, role, 'history', lead],
      enabled: !!lead,
      queryFn: ({ signal }) =>
        pages(
          (a, b) =>
            db
              .from('lead_activities')
              .select('id,actor_id,title,body,type,created_at')
              .eq('workspace_id', ws)
              .eq('lead_id', lead)
              .order('created_at', { ascending: false })
              .order('id')
              .range(a, b)
              .abortSignal(signal),
          signal,
        ),
    }).data ?? []
  );
}
export function useLines(doc: string) {
  const { ws, uid, role, financial } = useWorkspace();
  return (
    useQuery({
      queryKey: ['crm', uid, ws, role, 'lines', doc],
      enabled: !!doc && financial,
      queryFn: ({ signal }) =>
        checked(
          db
            .from('document_line_items')
            .select('id,description,quantity,unit_price,position')
            .eq('workspace_id', ws)
            .eq('document_id', doc)
            .order('position')
            .abortSignal(signal),
        ),
    }).data ?? []
  );
}
