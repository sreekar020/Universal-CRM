import { supabase } from '../../lib/supabase';
import { BUSINESS_NICHES, type BusinessNicheId } from '../../types/niche';

export async function loadAccount(id: string, signal: AbortSignal, selected?: string) {
  const [profile, preferences, members] = await Promise.all([
    supabase.from('profiles').select('id,full_name,phone').eq('id', id).abortSignal(signal).single(),
    supabase
      .from('user_preferences')
      .select(
        'language,whatsapp_sync_enabled,email_notifications_enabled,push_notifications_enabled,follow_up_reminders_enabled',
      )
      .eq('user_id', id)
      .abortSignal(signal)
      .single(),
    supabase
      .from('workspace_members')
      .select('workspace_id,role,workspaces(id,name,niche_id,address,email,phone,currency,timezone)')
      .eq('user_id', id)
      .eq('status', 'active')
      .order('workspace_id')
      .abortSignal(signal),
  ]);
  if (!profile.data || !preferences.data)
    throw new Error('Profile or preferences unavailable. Please retry.');
  if (!members.data) throw new Error('Could not load workspace memberships. Please retry.');
  const membership = members.data.find((m) => m.workspace_id === selected) ?? members.data[0] ?? null;
  const workspace = membership?.workspaces;
  if (membership && (!workspace || !Object.hasOwn(BUSINESS_NICHES, workspace.niche_id)))
    throw new Error('Workspace unavailable. Please retry.');
  return {
    memberships: members.data,
    profile: profile.data,
    preferences: preferences.data,
    membership,
    niche: workspace?.niche_id as BusinessNicheId | undefined,
  };
}
