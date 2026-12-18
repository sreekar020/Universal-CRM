// Keep credentials out of navigation state. Bootstrap processes the original OS URL.
export function redirectSystemPath({path}:{path:string}) {
  // Reject oversized or malformed external paths before route decoding.
  if (path.length > 2048) return '/';
  try { decodeURIComponent(path); } catch { return '/'; }
  return path.startsWith('universal-crm://auth/') || /[?#&](code|access_token|refresh_token)=/.test(path) ? '/' : path;
}
