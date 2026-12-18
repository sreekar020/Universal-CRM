import { supabase } from '../../lib/supabase';
import type { BusinessSetupFormData } from '../../schemas';
import type { BusinessNicheId } from '../../types/niche';

export async function completeWorkspaceSetup(niche: BusinessNicheId, form: BusinessSetupFormData) {
  const { data, error } = await supabase.rpc('complete_workspace_setup', {
    p_niche: niche,
    p_name: form.businessName,
    p_phone: form.businessPhone,
    p_email: form.businessEmail,
    p_address: form.businessAddress ?? '',
  });
  if (error || !data) throw new Error('Workspace setup failed');
  return data;
}
