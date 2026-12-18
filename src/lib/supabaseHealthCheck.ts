// ─────────────────────────────────────────────────────────────
//  Universal CRM — Development-Only Supabase Connectivity Check
//  Verifies env vars, client initialization, network reachability,
//  and publishable API key acceptance via non-mutating Auth GET.
//  Never logs credentials or creates test users/tables.
// ─────────────────────────────────────────────────────────────

import { getSupabaseEnv } from './env';
import { getSupabaseClient } from './supabase';

export interface SupabaseConnectivityResult {
  ok: boolean;
  stage: 'env' | 'client' | 'network' | 'auth-endpoint' | 'verified';
  httpStatus?: number;
  latencyMs?: number;
  message: string;
}

/**
 * Runs a non-mutating connectivity check against /auth/v1/settings.
 * Note: This verifies reachability and API key acceptance only.
 * Database schema & CRUD verification belong to Sprint 2.2.
 */
export async function checkSupabaseConnection(
  timeoutMs: number = 10000
): Promise<SupabaseConnectivityResult> {
  let env;
  try {
    env = getSupabaseEnv();
  } catch (err) {
    return {
      ok: false,
      stage: 'env',
      message: err instanceof Error ? err.message : 'Invalid Supabase environment configuration.',
    };
  }

  try {
    const client = getSupabaseClient();
    // Confirms client + storage adapter initialized without error (no network call when empty).
    await client.auth.getSession();
  } catch (err) {
    return {
      ok: false,
      stage: 'client',
      message:
        err instanceof Error
          ? `Supabase client initialization failed: ${err.message}`
          : 'Supabase client initialization failed.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const response = await fetch(`${env.url}/auth/v1/settings`, {
      method: 'GET',
      headers: {
        apikey: env.publishableKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    const latencyMs = Date.now() - startedAt;

    if (response.ok) {
      return {
        ok: true,
        stage: 'verified',
        httpStatus: response.status,
        latencyMs,
        message: `Connected to Supabase Auth endpoint (HTTP ${response.status} in ${latencyMs}ms). Publishable key accepted. (Database CRUD not tested in Sprint 2.1.)`,
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        stage: 'auth-endpoint',
        httpStatus: response.status,
        latencyMs,
        message: `Supabase project is reachable, but publishable key was rejected (HTTP ${response.status}). Check EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.`,
      };
    }

    return {
      ok: false,
      stage: 'auth-endpoint',
      httpStatus: response.status,
      latencyMs,
      message: `Supabase Auth endpoint returned unexpected HTTP ${response.status}.`,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      stage: 'network',
      message: isTimeout
        ? `Supabase connectivity check timed out after ${timeoutMs}ms.`
        : `Network error reaching Supabase project: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

