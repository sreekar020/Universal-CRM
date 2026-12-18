const AVATAR_PALETTE = ['#B8C5B2', '#C66A4A', '#87947A', '#D8AF62'] as const;

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function getAvatarBg(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash += id.charCodeAt(i);
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}
