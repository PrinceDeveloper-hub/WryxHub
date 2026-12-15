export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

/** Trimmed, lowercased username without a leading @. */
export function usernameLower(raw?: string | null) {
  return (raw ?? '').trim().replace(/^@+/, '').toLowerCase();
}

/** Trimmed username as typed (for display), without a leading @. */
export function cleanUsername(raw?: string | null) {
  return (raw ?? '').trim().replace(/^@+/, '');
}

/** Returns an error message, or null when the username is valid. */
export function validateUsername(raw?: string | null): string | null {
  const value = usernameLower(raw);
  if (!value) return 'Enter a username.';
  if (!USERNAME_RE.test(value)) {
    return `Use ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} letters, numbers, _ or . only.`;
  }
  return null;
}

/** Consistent presence label for Friends, Inbox, calls and member lists. */
export function presenceLabel(
  status: 'online' | 'idle' | 'dnd' | 'offline' | undefined,
  lastSeenAt?: number,
  now = Date.now()
): string {
  if (status === 'online') return 'Online';
  if (status === 'idle') return 'Idle';
  if (status === 'dnd') return 'Do Not Disturb';
  if (!lastSeenAt) return 'Offline';
  const diff = Math.max(0, now - lastSeenAt);
  if (diff < 45_000) return 'Online';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'Last seen just now';
  if (minutes < 60) return `Last seen ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Last seen ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `Last seen ${days}d ago`;
}
