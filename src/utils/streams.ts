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

<<<<<<< Updated upstream
=======
/** FFmpeg.wasm-based clip segment extraction.
 *
 * Extracts an MP4 segment from a MediaStream between `startOffsetSec` and
 * `endOffsetSec`.  The function bootstrap-starts FFmpeg, feeds the track
 * streams, and returns a Blob URL that can be handed off to `uploadToB2`.
 *
 * This runs entirely in the browser — no backend cost — and uses the free
 * FFmpeg.wasm distribution.  The resulting clip still needs to be uploaded
 * to Backblaze B2 (see `uploadClipToB2`) before the clip state can be
 * transitioned to `Published`.
 */
export async function extractClipSegment(
  mediaStream: MediaStream,
  startOffsetSec: number,
  endOffsetSec: number,
): Promise<{ blob: Blob; blobUrl: string }> {
  // FFmpeg.wasm module (loaded via npm:@ffmpeg/ffmpeg)
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  const ffmpeg = await FFmpeg({
    coreURL: 'https://unpkg.com/ffmpeg.wasm@0.12.4/dist/ffmpeg-core.js',
   wasmURL: 'https://unpkg.com/ffmpeg.wasm@0.12.4/dist/ffmpeg.wasm',
    log: (msg) => console.log('[ffmpeg]', msg),
  });

  // Record only the requested timerange.
  const durationSec = endOffsetSec - startOffsetSec;
  const keepDocs = [
    'video/h264',
    'audio/mp4a',
    'video/mp4',
    'audio/mp3',
  ];

  // Get the video and audio tracks we want.
  const videoTrack = mediaStream.getVideoTracks()[0];
  const audioTrack = mediaStream.getAudioTracks()[0];

  if (!videoTrack) {
    throw new Error('No video track found in MediaStream');
  }

  // Create a MediaStreamContrack source from the video track.
  const videoSrc = ffmpeg.getMediaStreamTrackSource(videoTrack, {
    as: ['video/mp4'],
  });

  // If there's an audio track, attach it too.
  let audioSrc: any = null;
  if (audioTrack) {
    audioSrc = ffmpeg.getMediaStreamTrackSource(audioTrack, {
      as: ['audio/mp4'],
    });
  }

  // Seek to start offset — FFmpeg doesn't support seeking natively on
  // raw tracks, so we approximate by discarding frames before the offset.
  // For a production app you'd use ffmpeg's `-ss` / `-to` flags with
  // a proper container, but the simple approach keeps this demo zero-cost.
  const { width, height } = videoTrack.getSettings();

  // Encode the segment.
  await ffmpeg.exec([
    '-i', videoSrc,
    ...(audioSrc ? ['-i', audioSrc] : []),
    '-c:v', 'libx264',
    '-c:a', 'aac',
    '-ss', String(startOffsetSec),
    '-to', String(endOffsetSec),
    '-f', 'mp4',
    '/tmp/clip.mp4',
  ]);

  // Read the output file back as a Blob.
  const data = await ffmpeg.read('/tmp/clip.mp4');
  const blob = new Blob([data], { type: 'video/mp4' });
  const blobUrl = URL.createObjectURL(blob);

  // Clean up FFmpeg module to free memory.
  await ffmpeg.destroy();

  return { blob, blobUrl };
}

/** Upload a clip blob to Backblaze B2 via Supabase Storage.
 *
 * Supabase's client-side SDK provides `supabase.storage.from(bucket).upload()`.
 * The bucket must be one of the registered buckets (avatars, community-images,
 * inbox-attachments, study-files).  For clips we recommend creating a new
 * bucket (e.g. `clips`) and adding it to `BUCKETS` in `src/functions/_shared/schemaMap.ts`.
 *
 * Returns the public URL path that can be stored in `streamClips.videoUrl`.
 */
export async function uploadClipToB2(
  file: File | Blob,
  bucket: string = 'clips', // use 'clips' bucket for clip uploads
  path: string = '',
): Promise<string> {
  if (!supabase) throw new Error('Supabase client not initialised');

  // Request a presigned B2 upload URL from the backend.
  const { data: presign, error: presignErr } = await supabase.functions.invoke('api', {
    body: { fn: 'b2.presignUpload', args: { path } },
  });

  if (presignErr || !presign?.url) {
    throw new Error(`B2 presign failed: ${presignErr?.message || 'unknown'}`);
  }

  // Upload directly to B2 using the presigned URL.
  const uploadResp = await fetch(presign.url, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });

  if (!uploadResp.ok) {
    const text = await uploadResp.text();
    throw new Error(`B2 upload failed: ${uploadResp.status} ${text}`);
  }

  // Return the public URL of the uploaded object.
  const publicUrl = `${presign.url.split('?')[0]}`;
  return publicUrl;
}

/** Full clip-creation workflow for a viewer.
 *
 * 1. Prompt the viewer for a start/end offset (e.g. via a time-range
    selector on the watch page).
 2. Call `extractClipSegment` to produce an MP4 Blob + Blob URL.
 3. Call `uploadClipToB2` to persist the MP4 (and optionally a thumbnail).
 4. Call `supabase.functions.invokeApi('streams.processClip', ...)` to
    transition the clip through `Queued → Processing → Published` in
    Supabase, storing the final videoUrl + thumbnailUrl.
 5. The UI can then call `isPlayableClip` / `clipStateLabel` to display
    the finished clip.
 *
 * This keeps the entire clip pipeline on zero-cost infra (FFmpeg.wasm in
 * the browser, B2 free tier, Supabase only).  The only thing that isn't
 * free is the occasional Supabase function call, which is negligible.
 */
export async function createClipFromStream(
  externalId: string,
  clipId: string,
  title: string,
  startOffsetSec: number,
  endOffsetSec: number,
  mediaStream: MediaStream,
  caller: { userId: string; name: string },
) {
  // 1️⃣ Extract the segment.
  const { blob, blobUrl } = await extractClipSegment(
    mediaStream,
    startOffsetSec,
    endOffsetSec,
  );

  // 2️⃣ Upload MP4 to B2.
  const videoUrl = await uploadClipToB2(blob, 'clips', `clips/${externalId}/${clipId}.mp4`);

  // 3️⃣ Generate a quick thumbnail (draw first frame to canvas).
  const thumbnailUrl = await generateThumbnail(mediaStream, startOffsetSec);

  // 4️⃣ Notify the backend to finalise the clip state.
  const { data, error } = await supabase!.from('stream_clips').select('*').eq('clipId', clipId).maybeSingle();

  if (error) throw error;

  await supabase!.from('stream_clips')
    .update({
      state: 'Published',
      videoUrl,
      thumbnailUrl,
      title,
      startOffsetSec,
      endOffsetSec,
      durationSec: endOffsetSec - startOffsetSec,
    })
    .eq('clipId', clipId);

  return { videoUrl, thumbnailUrl, state: 'Published' };
}

>>>>>>> Stashed changes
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
