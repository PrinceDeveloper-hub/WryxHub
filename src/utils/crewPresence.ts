const SESSION_KEY = 'wryxhub-crew-presence-session';

function makeSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * One presence session per browser tab. sessionStorage keeps separate tabs on
 * separate sessions while a reload reuses the tab's session id.
 */
export function getCrewPresenceSessionId() {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const next = makeSessionId();
    window.sessionStorage.setItem(SESSION_KEY, next);
    return next;
  } catch {
    // Storage blocked: fall back to a per-mount id.
    return makeSessionId();
  }
}
