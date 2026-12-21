/**
 * Shared call audio unlock. Call and Accept click handlers call
 * `primeCallAudio()` inside the user gesture to create/resume one shared
 * AudioContext and play a silent buffer. RemoteAudio reuses that unlocked
 * state instead of relying on `play()` rejection alone.
 */
let sharedCallAudioContext: AudioContext | null = null;
let callAudioPrimed = false;

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const candidate =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  return candidate ?? null;
}

export function getSharedCallAudioContext(): AudioContext | null {
  if (sharedCallAudioContext && sharedCallAudioContext.state !== 'closed') {
    return sharedCallAudioContext;
  }
  const Ctor = audioContextCtor();
  if (!Ctor) return null;
  try {
    sharedCallAudioContext = new Ctor();
    return sharedCallAudioContext;
  } catch {
    return null;
  }
}

/** Creates/resumes the shared AudioContext and plays one silent buffer. */
export function primeCallAudio(): boolean {
  const ctx = getSharedCallAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const channels = 1;
    const frames = 1;
    const sampleRate = ctx.sampleRate || 48000;
    const buffer = ctx.createBuffer(channels, frames, sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    callAudioPrimed = true;
    return true;
  } catch {
    return false;
  }
}

export function isCallAudioPrimed(): boolean {
  return callAudioPrimed && sharedCallAudioContext?.state === 'running';
}

export function releaseCallAudioContext(): void {
  callAudioPrimed = false;
  const ctx = sharedCallAudioContext;
  sharedCallAudioContext = null;
  if (ctx && ctx.state !== 'closed') {
    void ctx.close().catch(() => {});
  }
}

export const AUDIO_PLAY_TIMEOUT_MS = 3000;

/**
 * The unlock control must show whenever a live remote audio track exists and
 * no `playing` event has fired within the timeout, even if `play()` resolved
 * without the element actually starting playback.
 */
export function shouldShowAudioUnlockAfterTimeout(params: {
  hasLiveAudio: boolean;
  hasFiredPlaying: boolean;
  elapsedMs: number;
  timeoutMs?: number;
}): boolean {
  if (!params.hasLiveAudio || params.hasFiredPlaying) return false;
  const timeout = params.timeoutMs ?? AUDIO_PLAY_TIMEOUT_MS;
  return params.elapsedMs >= timeout;
}

export type SdpAudioDirection = 'sendrecv' | 'sendonly' | 'recvonly' | 'inactive' | 'unknown';

/** Reads the audio m-line direction from an SDP offer/answer. */
export function audioDirectionsFromSdp(sdp: string | null | undefined): SdpAudioDirection[] {
  if (!sdp) return [];
  const directions: SdpAudioDirection[] = [];
  let inAudio = false;
  let current: SdpAudioDirection = 'unknown';
  const lines = sdp.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('m=')) {
      if (inAudio) directions.push(current);
      inAudio = line.startsWith('m=audio');
      current = 'unknown';
      continue;
    }
    if (!inAudio) continue;
    const match = /^a=(sendrecv|sendonly|recvonly|inactive)$/.exec(line);
    if (match) current = match[1] as SdpAudioDirection;
  }
  if (inAudio) directions.push(current);
  return directions;
}

export interface RemoteAudioEntry {
  peerId: string;
  name: string;
  stream: MediaStream;
}

/**
 * Every received remote stream gets an audio element, independent of the
 * roster row status. The roster is used only to label the peer.
 */
export function selectRemoteAudioEntries(
  remoteStreams: ReadonlyMap<string, MediaStream>,
  participants: readonly { id: string; name: string; status?: string }[],
): RemoteAudioEntry[] {
  const names = new Map(participants.map((person) => [person.id, person.name]));
  return Array.from(remoteStreams.entries()).map(([peerId, stream]) => ({
    peerId,
    name: names.get(peerId) ?? peerId,
    stream,
  }));
}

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
