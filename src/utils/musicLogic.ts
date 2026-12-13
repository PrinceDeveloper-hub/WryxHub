import { MusicRepeatMode, MusicTrack, MusicVibe } from '../types';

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

export function createCustomTrack(input: {
  id: string;
  title: string;
  artist: string;
  vibe: MusicVibe;
  coverImage: string;
  addedBy: string;
  audioUrl?: string;
  durationSec?: number;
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
    album: input.audioUrl ? 'Custom Audio Track' : 'Squad Synth Mix',
    vibe: input.vibe,
    bpm: vibeBpm[input.vibe],
    durationSec: Math.max(30, Math.round(input.durationSec || 180)),
    coverImage: input.coverImage,
    liked: false,
    addedBy: input.addedBy,
    synthProfile: vibeSynth[input.vibe],
    audioUrl: input.audioUrl?.trim() || undefined,
    isCustom: true,
  };
}
