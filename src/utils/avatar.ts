/** Initials fallback used by avatars when no profile image is available. */
export function initialsForName(name?: string | null): string {
  const initials = (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return initials || 'ME';
}

/**
 * Adds a version query param so a replaced avatar at the same URL is fetched
 * again immediately instead of being served from the browser cache.
 */
export function withAvatarCacheBust(
  url?: string | null,
  timestamp?: number | null,
): string {
  const raw = (url ?? '').trim();
  if (!raw) return '';
  if (!timestamp || /^data:/i.test(raw)) return raw;

  const version = String(timestamp);
  if (raw.startsWith('/') || /^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw, 'https://wryxhub.invalid');
      parsed.searchParams.set('t', version);
      return raw.startsWith('/')
        ? `${parsed.pathname}${parsed.search}${parsed.hash}`
        : parsed.toString();
    } catch {
      // Fall through to plain string handling for unusual URLs.
    }
  }
  const [base, hash] = raw.split('#', 2);
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}t=${version}${hash ? `#${hash}` : ''}`;
}
