import { useEffect } from 'react';
import * as Linking from 'expo-linking';
import { QueryClient } from '@tanstack/react-query';
import { storage, supabase } from '../../lib/supabase';
import { useAppStore as store } from '../../store/appStore';
import { authService, recoveryKey } from './authService';
import { loadAccount } from './account';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 300000 } },
});
let revision = 0;
let busy = false;
let lastLink: string | undefined;
const logoutKey = 'univcrm-logout';

function clearPrivate() {
  revision++;
  void queryClient.cancelQueries();
  queryClient.clear();
  store.setState(store.getInitialState(), true);
}

function fail(message: string) {
  store.setState({ status: 'error', resolution: 'error', message });
}

export async function logout(global = false, completed = false) {
  if (busy) return;
  busy = true;
  clearPrivate();
  try {
    await storage.setItem(logoutKey, global ? 'global' : 'local');
    const result = await authService.signOut(global ? 'global' : 'local');
    if (!result.ok) return fail('Server sign-out could not be confirmed. Reconnect and retry.');
    await storage.removeItem(logoutKey);
    store.setState({ status: completed ? 'resetDone' : 'guest' });
  } catch {
    fail('Could not clear session storage. Please retry.');
  } finally {
    busy = false;
  }
}

export async function restore(selection?: string) {
  if (busy) return;
  const ticket = ++revision;
  const previous = store.getState();
  store.setState({ status: 'loading' });
  try {
    const pending = await storage.getItem(logoutKey);
    const recovery = await storage.getItem(recoveryKey);
    if (ticket !== revision) return;
    if (pending || recovery) return logout(pending === 'global', pending === 'global');
    const session = await authService.getSession();
    if (ticket !== revision) return;
    if (!session.ok) return fail(session.message);
    if (!session.value.data.session) {
      clearPrivate();
      return store.setState({ status: 'guest' });
    }
    const current = await authService.getCurrentUser();
    if (ticket !== revision) return;
    if (!current.ok) return fail(current.message);
    const user = current.value.data.user;
    if (!user?.email_confirmed_at) return logout();
    if (previous.user && previous.user.id !== user.id) {
      clearPrivate();
      return void restore();
    }
    store.setState({ resolution: 'loading' });
    const key = 'workspace-' + user.id;
    const preferred =
      selection ?? previous.account?.membership?.workspace_id ?? (await storage.getItem(key));
    if (ticket !== revision) return;
    if (preferred !== previous.account?.membership?.workspace_id && previous.account) {
      await queryClient.cancelQueries({ queryKey: ['crm'] });
      queryClient.removeQueries({ queryKey: ['crm'] });
    }
    const account = await queryClient.fetchQuery({
      queryKey: ['account', user.id],
      staleTime: 0,
      queryFn: ({ signal }) => loadAccount(user.id, signal, preferred ?? undefined),
    });
    if (ticket !== revision) return;
    if (account.membership) await storage.setItem(key, account.membership.workspace_id);
    else await storage.removeItem(key);
    if (ticket !== revision) return;
    store.setState({
      account,
      niche: account.niche ?? null,
      resolution: 'resolved',
      user: { id: user.id, email: user.email ?? '', fullName: account.profile.full_name },
      status: account.membership ? 'ready' : 'onboarding',
    });
  } catch (e) {
    if (ticket === revision)
      fail(
        e instanceof Error && /^(Profile|Workspace|Could not load workspace)/.test(e.message)
          ? e.message
          : 'Session unavailable. Please retry.',
      );
  }
}

export async function verifyResetCode(email: string, code: string) {
  if (busy || store.getState().status !== 'guest') return 'Please try again.';
  busy = true;
  try {
    const result = await authService.verifyRecoveryCode(email, code);
    if (!result.ok) return result.message;
    clearPrivate();
    store.setState({ status: 'recovery' });
    return null;
  } finally {
    busy = false;
  }
}

async function receive(url: string) {
  if (busy || lastLink === url || store.getState().status === 'recovery') return;
  lastLink = url;
  busy = true;
  clearPrivate();
  try {
    if (await storage.getItem(logoutKey)) return fail('Finish signing out before using a new link.');
    const result = await authService.handleAuthCallback(url);
    if (!result.ok) return store.setState({ status: 'linkError', message: result.message });
    if (result.value.recovery) return store.setState({ status: 'recovery' });
  } catch {
    return fail('Unable to process link. Please retry.');
  } finally {
    busy = false;
  }
  await restore();
}

const isLink = (url: string) =>
  url.length <= 2048 && (url.startsWith('universal-crm://auth/') || /[?&]code=/.test(url));
export function useAuthBootstrap() {
  useEffect(() => {
    let active = true;
    let started = false;
    const links = Linking.addEventListener('url', ({ url }) => {
      if (isLink(url)) void receive(url);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!started || busy || event === 'INITIAL_SESSION') return;
      const state = store.getState();
      if (event === 'SIGNED_OUT') {
        clearPrivate();
        store.setState({ status: 'guest' });
        return;
      }
      if (state.status === 'recovery' || event === 'PASSWORD_RECOVERY') return;
      if (session && session.user.id === state.user?.id && event !== 'USER_UPDATED') return;
      if (state.user && state.user.id !== session?.user.id) clearPrivate();
      const ticket = revision;
      setTimeout(() => {
        if (active && ticket === revision) void restore();
      }, 0);
    });
    Linking.getInitialURL()
      .then((url) => {
        if (!active) return;
        started = true;
        if (url && isLink(url) && lastLink !== url) void receive(url);
        else if (store.getState().status === 'loading') void restore();
      })
      .catch(() => {
        if (active) {
          started = true;
          fail('Could not open link. Please retry.');
        }
      });
    return () => {
      active = false;
      links.remove();
      subscription.unsubscribe();
    };
  }, []);
}
