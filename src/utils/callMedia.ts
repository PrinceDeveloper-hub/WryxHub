export type AudioPlaybackFailure = 'blocked' | 'aborted' | 'unsupported' | 'unknown';

/**
 * Browsers reject `HTMLMediaElement.play()` for remote call audio when
 * autoplay is blocked (NotAllowedError / SecurityError). Those failures need a
 * visible tap-to-enable control; AbortError just means a new stream replaced
 * the old one.
 */
export function classifyAudioPlayError(error: unknown): AudioPlaybackFailure {
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : error instanceof Error
        ? error.name
        : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'blocked';
    case 'AbortError':
      return 'aborted';
    case 'NotSupportedError':
      return 'unsupported';
    default:
      return 'unknown';
  }
}

export function shouldShowAudioUnlock(failure: AudioPlaybackFailure): boolean {
  return failure === 'blocked' || failure === 'unknown';
}

/**
 * Reads the readable reason out of a Convex mutation rejection. In production
 * a plain Error is redacted to "Server Error", while a ConvexError carries the
 * application message in `data` (a string or `{ message }`).
 */
export function describeSignalError(error: unknown): string {
  if (error && typeof error === 'object') {
    const record = error as { data?: unknown; message?: unknown };
    const data = record.data;
    if (typeof data === 'string' && data.trim()) return data;
    if (data && typeof data === 'object') {
      const nested = (data as { message?: unknown }).message;
      if (typeof nested === 'string' && nested.trim()) return nested;
    }
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
  }
  return error instanceof Error ? error.message : '';
}

const PERMANENT_SIGNAL_ERROR_RE =
  /(call not found|already ended|not active|not a participant|cannot signal yourself|rate limit|missing an sdp|sdp payload is too large|malformed sdp|invalid media state)/i;

/** A signaling rejection with a permanent reason must not be retried. */
export function isPermanentSignalError(error: unknown): boolean {
  return PERMANENT_SIGNAL_ERROR_RE.test(describeSignalError(error));
}

export function connectionFailureMessage(detail?: string | null): string {
  if (detail && detail.trim()) return detail.trim();
  return 'Peers could not connect directly. Try switching Wi-Fi or a mobile hotspot, then retry.';
}

const CONFIG_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 8000];

/** Returns the delay before the next room-config attempt, or null to stop. */
export function nextWebRTCConfigRetryDelay(attempt: number): number | null {
  if (!Number.isFinite(attempt) || attempt < 0) return null;
  return CONFIG_RETRY_DELAYS_MS[Math.floor(attempt)] ?? null;
}
