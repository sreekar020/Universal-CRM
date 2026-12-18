// ─────────────────────────────────────────────────────────────
//  Universal CRM — Singleton Supabase Client
//  Configured for Expo / React Native with URL polyfill,
//  chunked SecureStore persistence (native), safe localStorage
//  (web), SDK refresh coordination, and AppState token refresh lifecycle.
// ─────────────────────────────────────────────────────────────

import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.types';
import { getSupabaseEnv } from './env';
import {
  createChunkedSecureStorage,
  createWebStorage,
  type KeyValueStorageAdapter,
} from './secureStorage';

export const storage: KeyValueStorageAdapter =
  Platform.OS === 'web'
    ? createWebStorage()
    : createChunkedSecureStorage(SecureStore);

let clientInstance: SupabaseClient<Database> | null = null;
let appStateListenerRegistered = false;

function registerAppStateListener(client: SupabaseClient<Database>): void {
  if (Platform.OS === 'web' || appStateListenerRegistered) return;
  appStateListenerRegistered = true;

  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      client.auth.startAutoRefresh();
    } else {
      client.auth.stopAutoRefresh();
    }
  });
}

export function getSupabaseClient(): SupabaseClient<Database> {
  if (clientInstance) return clientInstance;

  const { url, publishableKey } = getSupabaseEnv();

  clientInstance = createClient<Database>(url, publishableKey, {
    db: { timeout: 20000 },
    global: {
      fetch: async (input, init) => {
        if (!String(input).includes('/auth/v1/')) return fetch(input, init);
        const controller = new AbortController();
        const abort = () => controller.abort();
        const timer = setTimeout(abort, 20000);
        init?.signal?.addEventListener('abort', abort);
        try {
          if (init?.signal?.aborted) abort();
          return await fetch(input, { ...init, signal: controller.signal });
        } finally {
          clearTimeout(timer);
          init?.signal?.removeEventListener('abort', abort);
        }
      },
    },
    auth: {
      flowType: 'pkce',
      storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      // @supabase/supabase-js 2.120+ deprecates the `lock` option in favor of
      // built-in lockless token refresh coordination. Storage access on native
      // is additionally serialized inside createChunkedSecureStorage().
    },
  });

  registerAppStateListener(clientInstance);
  return clientInstance;
}

/**
 * Convenience singleton export for standard imports.
 */
export const supabase: SupabaseClient<Database> = getSupabaseClient();
