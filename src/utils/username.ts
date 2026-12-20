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

export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export interface PresenceInfo {
  /** Effective status used for the indicator dot. */
  status: PresenceStatus;
  /** Human-readable label shown next to the dot. */
  label: string;
}

/**
 * Single source of truth for presence. Only an explicitly active account is
 * "Online"; an offline account keeps a muted status and shows its last-seen
 * time instead.
 */
export function resolvePresence(
  status: PresenceStatus | undefined,
  lastSeenAt?: number,
  now = Date.now()
): PresenceInfo {
  if (status === 'online') return { status: 'online', label: 'Online' };
  if (status === 'idle') return { status: 'idle', label: 'Idle' };
  if (status === 'dnd') return { status: 'dnd', label: 'Do Not Disturb' };
  if (!lastSeenAt) return { status: 'offline', label: 'Offline' };
  const diff = Math.max(0, now - lastSeenAt);
  if (diff < 45_000) return { status: 'offline', label: 'Last seen just now' };
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return { status: 'offline', label: 'Last seen just now' };
  if (minutes < 60) return { status: 'offline', label: `Last seen ${minutes}m ago` };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { status: 'offline', label: `Last seen ${hours}h ago` };
  const days = Math.floor(hours / 24);
  return { status: 'offline', label: `Last seen ${days}d ago` };
}

/** Consistent presence label for Friends, Inbox, calls and member lists. */
export function presenceLabel(
  status: PresenceStatus | undefined,
  lastSeenAt?: number,
  now = Date.now()
): string {
  return resolvePresence(status, lastSeenAt, now).label;
}
