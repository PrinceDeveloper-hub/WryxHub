/**
 * Pure helpers for the global call engine. Keeping session comparison,
 * duration and PiP stream selection here makes the lifecycle testable without
 * a DOM, a Convex deployment or a browser.
 */

export interface CallSessionParticipant {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
  initials?: string;
  status?: 'invited' | 'joined' | 'left' | 'declined';
  isMuted?: boolean;
  isCameraOn?: boolean;
  isScreenSharing?: boolean;
}

export interface CallSessionConfig {
  clientKey: string;
  configured: boolean;
  kind: 'voice' | 'video';
  callerName: string;
  callerEmail?: string;
  selfId: string | null;
  participants: CallSessionParticipant[];
  iceServers: RTCIceServer[];
  startWithAudioMuted: boolean;
  startWithVideoMuted: boolean;
  /** Duration starts when the call is answered, not while it is ringing. */
  timerRunning: boolean;
  /** Screen "Return to call" navigates to; party rooms key off clientKey. */
  screen: 'video-call' | 'direct-call' | 'party-room';
  title: string;
}

const SCALAR_FIELDS = [
  'clientKey',
  'configured',
  'kind',
  'callerName',
  'callerEmail',
  'selfId',
  'startWithAudioMuted',
  'startWithVideoMuted',
  'timerRunning',
  'screen',
  'title',
] as const;

function sameIceServers(a: RTCIceServer[], b: RTCIceServer[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((server, index) => {
    const other = b[index];
    const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
    const otherUrls = Array.isArray(other.urls) ? other.urls : [other.urls];
    return (
      urls.length === otherUrls.length &&
      urls.every((url, i) => url === otherUrls[i]) &&
      server.username === other.username &&
      server.credential === other.credential
    );
  });
}

function sameParticipant(
  a: CallSessionParticipant,
  b: CallSessionParticipant
): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.email === b.email &&
    a.avatar === b.avatar &&
    a.initials === b.initials &&
    a.status === b.status &&
    a.isMuted === b.isMuted &&
    a.isCameraOn === b.isCameraOn &&
    a.isScreenSharing === b.isScreenSharing
  );
}

/**
 * True when starting `next` would not change anything the peer engine cares
 * about. Navigation and unrelated App re-renders must not recreate peers.
 */
export function sameCallSession(
  current: CallSessionConfig | null,
  next: CallSessionConfig
): boolean {
  if (!current) return false;
  if (SCALAR_FIELDS.some((field) => current[field] !== next[field])) return false;
  if (!sameIceServers(current.iceServers, next.iceServers)) return false;
  return (
    current.participants.length === next.participants.length &&
    current.participants.every((person, index) =>
      sameParticipant(person, next.participants[index])
    )
  );
}

/** Wall-clock duration so background timer throttling cannot lose seconds. */
export function callElapsedSeconds(
  startedAt: number | null,
  now: number = Date.now()
): number {
  if (startedAt === null || !Number.isFinite(startedAt)) return 0;
  return Math.max(0, Math.floor((now - startedAt) / 1000));
}

export interface StreamLike {
  getVideoTracks(): { readyState: string; enabled: boolean }[];
  getAudioTracks(): { readyState: string; enabled: boolean }[];
}

export function hasLiveVideo(stream: StreamLike | null | undefined): boolean {
  return Boolean(
    stream?.getVideoTracks().some(
      (track) => track.readyState === 'live' && track.enabled
    )
  );
}

/**
 * The PiP window shows one remote participant. Prefer an enabled video track,
 * then any stream with audio, then the first stream received. Audio playback
 * stays in the main document, so the PiP video element is always muted.
 */
export function selectPipStream(
  streams: ReadonlyMap<string, StreamLike>,
  preferredPeerId?: string | null
): { peerId: string; stream: StreamLike } | null {
  const entries = Array.from(streams.entries());
  if (entries.length === 0) return null;
  const preferred = preferredPeerId
    ? entries.find(([peerId]) => peerId === preferredPeerId)
    : undefined;
  if (preferred && hasLiveVideo(preferred[1])) return { peerId: preferred[0], stream: preferred[1] };
  const withVideo = entries.find(([, stream]) => hasLiveVideo(stream));
  if (withVideo) return { peerId: withVideo[0], stream: withVideo[1] };
  const withAudio = entries.find(([, stream]) =>
    stream.getAudioTracks().some((track) => track.readyState === 'live')
  );
  if (withAudio) return { peerId: withAudio[0], stream: withAudio[1] };
  return { peerId: entries[0][0], stream: entries[0][1] };
}

/** Compact mini-player geometry shared by both PiP APIs. */
export const PIP_WIDTH = 320;
export const PIP_HEIGHT = 200;
