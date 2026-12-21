import { MusicRepeatMode, MusicTrack, MusicVibe } from '../types';
import {
  isAllowedStreamUrl,
  jamendoLibraryTrackId,
  type JamendoTrack,
  type JamendoTrackSnapshot,
} from '../../shared/jamendo';

export type MusicFilterTab = 'all' | MusicVibe | 'favorites' | 'custom';

export function formatTrackDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function isValidAudioUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:audio/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function filterMusicTracks(
  tracks: MusicTrack[],
  filter: MusicFilterTab,
  query: string
): MusicTrack[] {
  const q = query.trim().toLowerCase();
  return tracks.filter((track) => {
    const matchesFilter =
      filter === 'all'
        ? true
        : filter === 'favorites'
        ? track.liked
        : filter === 'custom'
        ? Boolean(track.isCustom)
        : track.vibe === filter;

    const matchesQuery =
      !q ||
      track.title.toLowerCase().includes(q) ||
      track.artist.toLowerCase().includes(q) ||
      track.album.toLowerCase().includes(q) ||
      track.vibe.toLowerCase().includes(q);

    return matchesFilter && matchesQuery;
  });
}

export function cycleRepeatMode(current: MusicRepeatMode): MusicRepeatMode {
  if (current === 'off') return 'all';
  if (current === 'all') return 'one';
  return 'off';
}

export function getNextTrackId(
  tracks: MusicTrack[],
  currentTrackId: string,
  queueIds: string[],
  options: {
    shuffle: boolean;
    repeat: MusicRepeatMode;
    randomFn?: () => number;
    fromTrackEnd?: boolean;
  }
): { nextTrackId: string | null; remainingQueue: string[] } {
  if (tracks.length === 0) {
    return { nextTrackId: null, remainingQueue: [] };
  }

  if (options.fromTrackEnd && options.repeat === 'one') {
    return { nextTrackId: currentTrackId, remainingQueue: queueIds };
  }

  // Pull from user queue first if any valid track is queued
  const validQueue = queueIds.filter((id) => tracks.some((t) => t.id === id));
  if (validQueue.length > 0) {
    const [nextFromQueue, ...rest] = validQueue;
    return { nextTrackId: nextFromQueue, remainingQueue: rest };
  }

  const currentIdx = tracks.findIndex((t) => t.id === currentTrackId);
  if (options.shuffle && tracks.length > 1) {
    const candidates = tracks.filter((t) => t.id !== currentTrackId);
    const r = Math.min(0.999999, Math.max(0, (options.randomFn ?? Math.random)()));
    const picked = candidates[Math.floor(r * candidates.length)];
    return { nextTrackId: picked.id, remainingQueue: [] };
  }

  const nextIdx = currentIdx < 0 ? 0 : currentIdx + 1;
  if (nextIdx >= tracks.length) {
    if (options.repeat === 'off' && options.fromTrackEnd) {
      return { nextTrackId: null, remainingQueue: [] };
    }
    return { nextTrackId: tracks[0].id, remainingQueue: [] };
  }

  return { nextTrackId: tracks[nextIdx].id, remainingQueue: [] };
}

export function getPreviousTrackAction(
  tracks: MusicTrack[],
  currentTrackId: string,
  currentTimeSec: number
): { action: 'restart' | 'switch'; trackId: string | null } {
  if (tracks.length === 0) {
    return { action: 'restart', trackId: null };
  }
  if (currentTimeSec > 3) {
    return { action: 'restart', trackId: currentTrackId };
  }
  const currentIdx = tracks.findIndex((t) => t.id === currentTrackId);
  const prevIdx = currentIdx <= 0 ? tracks.length - 1 : currentIdx - 1;
  return { action: 'switch', trackId: tracks[prevIdx].id };
}

export function toggleQueueTrack(queueIds: string[], trackId: string): string[] {
  if (queueIds.includes(trackId)) {
    return queueIds.filter((id) => id !== trackId);
  }
  return [...queueIds, trackId];
}

/** Move `trackId` to the front of the Up Next queue (deduplicated). */
export function playNextTrack(queueIds: string[], trackId: string): string[] {
  return [trackId, ...queueIds.filter((id) => id !== trackId)];
}

/** Remove a track from the Up Next queue. */
export function removeQueueTrack(queueIds: string[], trackId: string): string[] {
  return queueIds.filter((id) => id !== trackId);
}

/**
 * Reorder the queue by moving one entry to a new index. Out-of-range indices
 * are ignored so stale UI indices cannot corrupt the queue.
 */
export function reorderQueueTrack(queueIds: string[], fromIndex: number, toIndex: number): string[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queueIds.length ||
    toIndex >= queueIds.length
  ) {
    return queueIds;
  }
  const next = [...queueIds];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/** Move a queued track one slot earlier (`-1`) or later (`+1`). */
export function moveQueueTrack(queueIds: string[], index: number, delta: -1 | 1): string[] {
  return reorderQueueTrack(queueIds, index, index + delta);
}

const VIBE_FALLBACK_PROFILE: Record<MusicVibe, MusicTrack['synthProfile']> = {
  lofi: 'midnight-lofi',
  synthwave: 'neon-synth',
  raid: 'raid-pulse',
  ambient: 'orbital-chill',
};

const VIBE_FALLBACK_BPM: Record<MusicVibe, number> = {
  lofi: 84,
  synthwave: 116,
  raid: 132,
  ambient: 78,
};

/** Convert a Jamendo track into the player's `MusicTrack` shape. */
export function musicTrackFromJamendo(
  track: JamendoTrack,
  addedBy: string,
  fallbackCover: string
): MusicTrack {
  return {
    id: jamendoLibraryTrackId(track),
    title: track.title,
    artist: track.artist,
    album: track.album ?? 'Single',
    vibe: track.vibe,
    bpm: VIBE_FALLBACK_BPM[track.vibe],
    durationSec: Math.max(1, Math.round(track.durationSec)),
    coverImage: track.coverImage ?? fallbackCover,
    liked: false,
    addedBy,
    synthProfile: VIBE_FALLBACK_PROFILE[track.vibe],
    audioUrl: track.streamAllowed ? track.streamUrl ?? undefined : undefined,
    isCustom: true,
    source: 'jamendo',
    nonCommercial: track.nonCommercial,
    artistId: track.artistId,
    albumId: track.albumId,
    licenseCcurl: track.licenseCcurl,
  };
}

/** Build a DB-safe snapshot from a player track (lounge likes sync). */
export function snapshotMusicTrack(track: MusicTrack): JamendoTrackSnapshot {
  const streamUrl = track.audioUrl && isAllowedStreamUrl(track.audioUrl) ? track.audioUrl : null;
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    artistId: track.artistId ?? null,
    album: track.album && track.album !== 'Squad Synth Mix' ? track.album : null,
    albumId: track.albumId ?? null,
    coverImage: /^https?:\/\//.test(track.coverImage) ? track.coverImage : null,
    durationSec: Math.max(1, Math.round(track.durationSec)),
    vibe: track.vibe,
    streamUrl,
    nonCommercial: Boolean(track.nonCommercial),
    licenseCcurl: track.licenseCcurl ?? null,
  };
}

/** Rebuild a player track from a liked-songs / playlist snapshot. */
export function musicTrackFromSnapshot(
  snapshot: JamendoTrackSnapshot,
  addedBy: string,
  fallbackCover: string
): MusicTrack {
  const streamUrl = isAllowedStreamUrl(snapshot.streamUrl) ? snapshot.streamUrl : null;
  return {
    id: snapshot.id,
    title: snapshot.title,
    artist: snapshot.artist,
    album: snapshot.album ?? 'Single',
    vibe: snapshot.vibe,
    bpm: VIBE_FALLBACK_BPM[snapshot.vibe],
    durationSec: Math.max(1, Math.round(snapshot.durationSec)),
    coverImage: snapshot.coverImage ?? fallbackCover,
    liked: false,
    addedBy,
    synthProfile: VIBE_FALLBACK_PROFILE[snapshot.vibe],
    audioUrl: streamUrl ?? undefined,
    isCustom: true,
    source: snapshot.id.startsWith('jamendo-') ? 'jamendo' : 'custom',
    nonCommercial: snapshot.nonCommercial,
    artistId: snapshot.artistId,
    albumId: snapshot.albumId,
    licenseCcurl: snapshot.licenseCcurl,
  };
}

export function createCustomTrack(input: {
  id: string;
  title: string;
  artist: string;
  vibe: MusicVibe;
  coverImage: string;
  addedBy: string;
  audioUrl?: string;
  durationSec?: number;
  /** Album name from an external catalogue (e.g. Jamendo); falls back to a generic label. */
  album?: string;
  source?: 'custom' | 'jamendo';
  nonCommercial?: boolean;
  artistId?: string | null;
  albumId?: string | null;
  licenseCcurl?: string | null;
}): MusicTrack {
  const cleanTitle = input.title.trim();
  const cleanArtist = input.artist.trim() || 'Squad Upload';
  const vibeBpm: Record<MusicVibe, number> = {
    lofi: 84,
    synthwave: 116,
    raid: 132,
    ambient: 78,
  };
  const vibeSynth: Record<MusicVibe, MusicTrack['synthProfile']> = {
    lofi: 'midnight-lofi',
    synthwave: 'neon-synth',
    raid: 'raid-pulse',
    ambient: 'orbital-chill',
  };

  return {
    id: input.id,
    title: cleanTitle,
    artist: cleanArtist,
    album: input.album?.trim() || (input.audioUrl ? 'Custom Audio Track' : 'Squad Synth Mix'),
    vibe: input.vibe,
    bpm: vibeBpm[input.vibe],
    durationSec: Math.max(30, Math.round(input.durationSec || 180)),
    coverImage: input.coverImage,
    liked: false,
    addedBy: input.addedBy,
    synthProfile: vibeSynth[input.vibe],
    audioUrl: input.audioUrl?.trim() || undefined,
    isCustom: true,
    source: input.source ?? 'custom',
    nonCommercial: input.nonCommercial,
    artistId: input.artistId ?? null,
    albumId: input.albumId ?? null,
    licenseCcurl: input.licenseCcurl ?? null,
  };
}
