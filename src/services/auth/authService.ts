import { supabase, storage } from '../../lib/supabase';
import { getSupabaseEnv } from '../../lib/env';
import type { LoginFormData, RegisterFormData } from '../../schemas';

const auth = supabase.auth;
const verify = 'universal-crm://auth/callback';
const reset = 'universal-crm://auth/reset-password';
// Hosted Supabase requires a custom mailer or a paid plan to install the OTP template.
// The local stack already serves the template from supabase/templates/recovery.html.
export const useRecoveryCode = process.env.EXPO_PUBLIC_RECOVERY_MODE === 'otp' ||
  getSupabaseEnv().url.startsWith('http://');
export const recoveryCodePattern = /^[0-9]{8}$/;
const invalidCode = 'This code is incorrect or expired. Try the latest code or request a new one.';
const invalid = 'Link invalid, expired or already used. Sign in or request another link on this device.';
const messages: Record<string,string> = {
  invalid_credentials: 'Incorrect email or password.',
  registration_incomplete: 'Unable to create an account. Try signing in or resetting your password.',
  email_not_confirmed: 'Check your email to verify your account first.',
  weak_password: 'Choose a stronger password.',
  same_password: 'Choose a different password.',
  email_address_invalid: 'Enter a valid email address.',
  bad_code_verifier: invalid,
  validation_failed: 'Check the entered details and try again.',
  refresh_token_not_found: 'Session expired. Sign in again.',
  session_expired: 'Session expired. Sign in again.',
  session_not_found: 'Session expired. Please sign in again.',
  otp_expired: invalidCode,
  invalid_recovery_code: invalidCode,
  flow_state_expired: invalid,
  flow_state_not_found: invalid,
  pkce_code_verifier_not_found: invalid,
};

export function authError(error: unknown) {
  const { code, status, name } = (error ?? {}) as { code?: string; status?: number; name?: string };
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Too many requests. Try again later.';
  if (status === 504 || name === 'AbortError') return 'Request timed out. Please retry.';
  if (name === 'AuthRetryableFetchError' || name === 'TypeError') return 'Connection failed or timed out. Please retry.';
  return messages[code ?? ''] ?? 'Unable to complete the request. Please try again.';
}

async function run<T>(operation: () => Promise<T & {error: unknown}>) {
  try {
    const result = await operation();
    if (result.error) throw result.error;
    return {ok:true as const, value:result};
  } catch (error) {
    return {ok:false as const, message:authError(error), code:(error as {code?:string})?.code};
  }
}

// Both operations are direct requests without redirect challenges. Keep the SDK's
// PKCE configuration for deployments that still use email links.
async function postEmailAuth(path: 'signup' | 'recover', payload: object) {
  const { url, publishableKey } = getSupabaseEnv();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(url + '/auth/v1/' + path, {
      method: 'POST',
      headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const body = await response.json() as {
      error_code?: string;
      access_token?: string;
      refresh_token?: string;
    };
    if (!response.ok) {
      const code = body.error_code;
      if (path === 'recover' && code === 'user_not_found') return {};
      if (code === 'user_already_exists' || code === 'email_exists') {
        throw { code: 'registration_incomplete' };
      }
      throw { code, status: response.status };
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export const recoveryKey = 'univcrm-recovery';
let recoveryUser: string | undefined;
export const authService = {
  signUp: ({email,password,fullName,phone}:RegisterFormData) => run(async () => {
    const body = await postEmailAuth('signup', {
      email, password, data: { full_name: fullName.trim(), phone: phone.trim() },
    });
    if (!body.access_token || !body.refresh_token) throw { code: 'registration_incomplete' };
    const { error } = await auth.setSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token,
    });
    return { error };
  }),
  signIn: ({identifier,password}:LoginFormData) => run(()=>auth.signInWithPassword({email:identifier,password})),
  resendVerificationEmail: (email:string) => run(()=>auth.resend({type:'signup',email,options:{emailRedirectTo:verify}})),
  requestPasswordReset: (email: string) => run(async () => {
    if (!useRecoveryCode) {
      const { error } = await auth.resetPasswordForEmail(email, { redirectTo: reset });
      return { error: error?.code === 'user_not_found' ? null : error };
    }
    await postEmailAuth('recover', { email });
    return { error: null };
  }),
  verifyRecoveryCode: (email: string, token: string) => run(async () => {
    if (!recoveryCodePattern.test(token)) throw { code: 'invalid_recovery_code' };
    recoveryUser = undefined;
    // Persist only a flag before the SDK saves a session. An interrupted reset
    // must sign out on restart instead of restoring access to the dashboard.
    await storage.setItem(recoveryKey, 'pending');
    const { data, error } = await auth.verifyOtp({ email, token, type: 'recovery' });
    if (error || !data.session) {
      await storage.removeItem(recoveryKey);
      if (error && ![400, 401, 403, 422].includes(error.status ?? 0)) throw error;
      throw { code: 'invalid_recovery_code' };
    }
    recoveryUser = data.session.user.id;
    return { error: null };
  }),
  getSession: () => run(()=>auth.getSession()),
  getCurrentUser: () => run(()=>auth.getUser()),
  signOut: (scope:'local'|'global'='local') => run(async()=>{
    recoveryUser = undefined;
    const result = await auth.signOut({scope});
    if (!result.error) await storage.removeItem(recoveryKey);
    return result;
  }),
  handleAuthCallback: (url:string) => run(async()=>{
    const [path,query] = url.split('?');
    const recovery = !useRecoveryCode && path === reset;
    if ((!recovery && path !== verify) || url.split('?').length !== 2 || !/^(code|sb_flow_id)=[a-zA-Z0-9_-]+(&(code|sb_flow_id)=[a-zA-Z0-9_-]+)?$/.test(query)) throw {code:'otp_expired'};
    const params = new URLSearchParams(query);
    const match = params.getAll('code');
    if (match.length !== 1) throw {code:'otp_expired'};
    await storage.setItem(recoveryKey,'pending');
    const {data,error} = await auth.exchangeCodeForSession(match[0], {flowId:params.get('sb_flow_id') ?? undefined});
    if (error || !data.session) {
      await storage.removeItem(recoveryKey);
      throw error ?? {code:'otp_expired'};
    }
    if (('redirectType' in data && data.redirectType === 'recovery') !== recovery) {
      await authService.signOut();
      throw {code:'otp_expired'};
    }
    if (!recovery) await storage.removeItem(recoveryKey);
    recoveryUser = recovery ? data.session.user.id : undefined;
    return {error:null,recovery};
  }),
  updatePassword: (password:string) => run(async()=>{
    const {data,error} = await auth.getUser();
    if (error) throw error;
    if (!recoveryUser || data.user.id !== recoveryUser) throw {code:'session_not_found'};
    return auth.updateUser({password});
  }),
};
