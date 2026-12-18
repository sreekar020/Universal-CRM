// ─────────────────────────────────────────────────────────────
//  Universal CRM — Environment Variable Validation
//  Validates public Supabase client config without exposing secrets.
// ─────────────────────────────────────────────────────────────

export interface SupabaseEnv {
  url: string;
  publishableKey: string;
}

function isLocalHttpUrl(parsed: URL): boolean {
  if (parsed.protocol !== 'http:') return false;
  return (
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '10.0.2.2'
  );
}

function isServiceRoleJwt(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    if (typeof globalThis.atob !== 'function') return false;
    const payload = JSON.parse(globalThis.atob(padded)) as { role?: unknown };
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

export function getSupabaseEnv(): SupabaseEnv {
  // Static dot access is required so Expo inlines EXPO_PUBLIC_* values at bundle time.
  const rawUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const rawKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  const url = rawUrl?.trim();
  const publishableKey = rawKey?.trim();

  const missing: string[] = [];
  if (!url) missing.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!publishableKey) missing.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY');

  if (missing.length > 0) {
    throw new Error(
      `Missing required Supabase environment variable(s): ${missing.join(', ')}. ` +
        'Copy .env.example to .env, add your hosted project values, and restart Expo with -c.'
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url as string);
  } catch {
    throw new Error(
      'EXPO_PUBLIC_SUPABASE_URL is not a valid URL. Expected format: https://<project-ref>.supabase.co'
    );
  }

  if (parsedUrl.protocol !== 'https:' && !isLocalHttpUrl(parsedUrl)) {
    throw new Error(
      'EXPO_PUBLIC_SUPABASE_URL must use HTTPS (HTTP is only permitted for localhost, 127.0.0.1, or 10.0.2.2).'
    );
  }

  const key = publishableKey as string;
  if (key.startsWith('sb_secret_') || isServiceRoleJwt(key)) {
    throw new Error(
      'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a public/publishable key, never a secret or service_role key.'
    );
  }

  return {
    url: parsedUrl.origin,
    publishableKey: key,
  };
}

