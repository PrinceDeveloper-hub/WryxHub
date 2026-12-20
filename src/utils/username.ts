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
 * Open tabs beat presence every 25s (heartbeat in App.tsx) and the server
 * applies the same 45s window (presenceOf in convex/lib/userHelpers). A row
 * older than this is stale cached data — a crashed tab or a query result
 * computed while the user was still online — and must never keep a green dot.
 */
const PRESENCE_FRESH_WINDOW_MS = 45_000;

/**
 * Single source of truth for presence. Only an explicitly active account with
 * a fresh heartbeat is "Online"; stale or offline accounts get a muted status
 * and their last-seen time instead. Dot and label come from this one call, so
 * badges rendered from it can never contradict each other.
 */
export function resolvePresence(
  status: PresenceStatus | undefined,
  lastSeenAt?: number,
  now = Date.now()
): PresenceInfo {
  const stale =
    typeof lastSeenAt === 'number' &&
    now - lastSeenAt > PRESENCE_FRESH_WINDOW_MS;
  if (!stale) {
    if (status === 'online') return { status: 'online', label: 'Online' };
    if (status === 'idle') return { status: 'idle', label: 'Idle' };
    if (status === 'dnd') return { status: 'dnd', label: 'Do Not Disturb' };
  }
  if (!lastSeenAt) return { status: 'offline', label: 'Offline' };
  const diff = Math.max(0, now - lastSeenAt);
  if (diff < PRESENCE_FRESH_WINDOW_MS) {
    return { status: 'offline', label: 'Last seen just now' };
  }
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return { status: 'offline', label: 'Last seen just now' };
  if (minutes < 60) return { status: 'offline', label: `Last seen ${minutes}m ago` };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { status: 'offline', label: `Last seen ${hours}h ago` };
  const days = Math.floor(hours / 24);
  return { status: 'offline', label: `Last seen ${days}d ago` };
}

/**
 * The single boolean presence check for online counts, filters and badge
 * decisions. True only when the effective status is online, so it can never
 * disagree with the dot/label pair rendered by resolvePresence.
 */
export function isUserOnline(
  user: { status?: PresenceStatus; lastSeenAt?: number },
  now = Date.now()
): boolean {
  return resolvePresence(user.status, user.lastSeenAt, now).status === 'online';
}

/** Consistent presence label for Friends, Inbox, calls and member lists. */
export function presenceLabel(
  status: PresenceStatus | undefined,
  lastSeenAt?: number,
  now = Date.now()
): string {
  return resolvePresence(status, lastSeenAt, now).label;
}
