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

export function connectionFailureMessage(
  turnConfigured?: boolean,
  detail?: string | null
): string {
  if (detail && detail.trim()) return detail.trim();
  if (turnConfigured === false) {
    return 'Peers could not connect directly. This network pair needs a TURN relay — try another Wi-Fi or a mobile hotspot, then retry.';
  }
  return 'Peers could not connect. Check both connections, then retry.';
}

const CONFIG_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 8000];

/** Returns the delay before the next room-config attempt, or null to stop. */
export function nextWebRTCConfigRetryDelay(attempt: number): number | null {
  if (!Number.isFinite(attempt) || attempt < 0) return null;
  return CONFIG_RETRY_DELAYS_MS[Math.floor(attempt)] ?? null;
}
