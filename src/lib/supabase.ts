// ─────────────────────────────────────────────────────────────
//  Universal CRM — Singleton Supabase Client
//  Configured for Expo / React Native with URL polyfill,
//  chunked SecureStore persistence (native), safe localStorage
//  (web), processLock, and AppState token refresh lifecycle.
// ─────────────────────────────────────────────────────────────

import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseEnv } from './env';
import {
  createChunkedSecureStorage,
  createWebStorage,
  type KeyValueStorageAdapter,
} from './secureStorage';

const storage: KeyValueStorageAdapter =
  Platform.OS === 'web'
    ? createWebStorage()
    : createChunkedSecureStorage(SecureStore);

let clientInstance: SupabaseClient | null = null;
let appStateListenerRegistered = false;

function registerAppStateListener(client: SupabaseClient): void {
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

export function getSupabaseClient(): SupabaseClient {
  if (clientInstance) return clientInstance;

  const { url, publishableKey } = getSupabaseEnv();

  clientInstance = createClient(url, publishableKey, {
    auth: {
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
export const supabase: SupabaseClient = getSupabaseClient();
