/**
 * Streams & Replays client helpers.
 *
 * The server (supabase/functions/api/core/streams.ts) is the authority for
 * capacity and state transitions; these helpers keep the client honest so the
 * UI never offers actions that the backend will reject, and turns server
 * errors into readable messages.
 */

export const DEFAULT_MAX_VIEWERS = 20;

export type StreamStatus = 'live' | 'paused' | 'ended';

export interface StreamRoom {
  id: string;
  externalId: string;
  title: string;
  description: string;
  category: string;
  status: StreamStatus;
  startedBy: string;
  startedByName: string;
  startedByEmail: string;
  startedAt: number;
  endedAt: number | null;
  viewerCount: number;
  maxViewers: number;
  thumbnailUrl: string | null;
  clientKey: string;
  webrtcRoomName: string;
  recordingEnabled: boolean;
  recordingPeerId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface JoinResult {
  ok: boolean;
  viewerId?: string;
  alreadyJoined?: boolean;
  reason?: string;
}

/**
 * True when a viewer should be offered the Join button for this stream.
 * Mirrors the server rules: live + not already joined + below capacity.
 */
export function canJoinStream(input: {
  status: string;
  joined: boolean;
  viewerCount: number;
  maxViewers: number;
}): boolean {
  if (input.status !== 'live') return false;
  if (input.joined) return false;
  return input.viewerCount < input.maxViewers;
}

/**
 * Builds the "at capacity" message from the backend rejection, used to show a
 * clear reason when the 21st viewer is rejected.
 */
export function describeStreamError(error: unknown): string {
  if (!error) return 'Something went wrong.';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    const message = error.message.trim();
    const colon = message.indexOf(': ');
    if (colon !== -1 && colon + 2 < message.length) {
      const tail = message.slice(colon + 2);
      if (!tail.startsWith('Uncaught')) return tail;
    }
    return message || 'Something went wrong.';
  }
  return 'Something went wrong.';
}

/**
 * Maps a clip state to the badge label shown in the UI. Server states are
 * Queued | Processing | Uploading | Published | Failed.
 */
export function clipStateLabel(state: string): string {
  switch (state) {
    case 'Published':
      return 'Published';
    case 'Processing':
      return 'Processing';
    case 'Uploading':
      return 'Uploading';
    case 'Failed':
      return 'Failed';
    case 'Queued':
    default:
      return 'Queued';
  }
}

/**
 * True when a clip is playable (published with a video URL).
 */
export function isPlayableClip(clip: { state: string; videoUrl?: string | null }): boolean {
  return clip.state === 'Published' && Boolean(clip.videoUrl);
}

/** Generate a single-frame thumbnail from a MediaStream at the given offset.
 *
 * Draws the video frame to a canvas and returns a data URL that can be
 * stored as the clip's thumbnail or uploaded to B2 separately.
 */
export async function generateThumbnail(
  mediaStream: MediaStream,
  offsetSec: number,
): Promise<string> {
  const video = document.createElement('video');
  video.srcObject = mediaStream;
  await video.play();

  // Seek to the offset (works for looping streams; for live streams you
  // may want to use the nearest keyframe).
  video.currentTime = Math.max(0, offsetSec);

  await video.oncanplaythrough;

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  return dataUrl;
}

/** Human-readable duration label for seconds (used by the watch page). */
export function formatDurationLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

/**
 * Normalizes a raw backend stream doc into the client StreamRoom shape.
 * Tolerates partial/null fields so a missing column never crashes the UI.
 */
export function normalizeStreamRoom(raw: Record<string, unknown>): StreamRoom {
  const maxViewers = Number(raw.maxViewers ?? DEFAULT_MAX_VIEWERS);
  return {
    id: String(raw.id ?? ''),
    externalId: String(raw.externalId ?? ''),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    category: String(raw.category ?? ''),
    status: (raw.status as StreamStatus) ?? 'ended',
    startedBy: String(raw.startedBy ?? ''),
    startedByName: String(raw.startedByName ?? ''),
    startedByEmail: String(raw.startedByEmail ?? ''),
    startedAt: Number(raw.startedAt ?? 0),
    endedAt: raw.endedAt == null ? null : Number(raw.endedAt),
    viewerCount: Number(raw.viewerCount ?? 0),
    maxViewers: maxViewers > 0 ? maxViewers : DEFAULT_MAX_VIEWERS,
    thumbnailUrl: (raw.thumbnailUrl as string) ?? null,
    clientKey: String(raw.clientKey ?? `stream-${raw.externalId ?? ''}`),
    webrtcRoomName: String(raw.webrtcRoomName ?? ''),
    recordingEnabled: Boolean(raw.recordingEnabled),
    recordingPeerId: (raw.recordingPeerId as string) ?? null,
    createdAt: Number(raw.createdAt ?? 0),
    updatedAt: Number(raw.updatedAt ?? 0),
  };
}
