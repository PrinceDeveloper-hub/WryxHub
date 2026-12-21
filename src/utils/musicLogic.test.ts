import test from 'node:test';
import assert from 'node:assert/strict';
import { MusicTrack } from '../types';
import {
  createCustomTrack,
  cycleRepeatMode,
  filterMusicTracks,
  formatTrackDuration,
  getNextTrackId,
  getPreviousTrackAction,
  isValidAudioUrl,
  moveQueueTrack,
  musicTrackFromJamendo,
  musicTrackFromSnapshot,
  playNextTrack,
  removeQueueTrack,
  reorderQueueTrack,
  snapshotMusicTrack,
  toggleQueueTrack,
} from './musicLogic';
import type { JamendoTrack } from '../../shared/jamendo';

const SAMPLE_TRACKS: MusicTrack[] = [
  {
    id: 't1',
    title: 'Midnight Lo-Fi',
    artist: 'Wryx Beats',
    album: 'Vol 1',
    vibe: 'lofi',
    bpm: 84,
    durationSec: 180,
    coverImage: '/cover1.jpg',
    liked: true,
    addedBy: 'TestPerson',
    synthProfile: 'midnight-lofi',
  },
  {
    id: 't2',
    title: 'Neon Overdrive',
    artist: 'Kira',
    album: 'Cyber OST',
    vibe: 'synthwave',
    bpm: 118,
    durationSec: 210,
    coverImage: '/cover2.jpg',
    liked: false,
    addedBy: 'SecondPerson',
    synthProfile: 'neon-synth',
  },
  {
    id: 't3',
    title: 'Boss Rush',
    artist: 'Valkyrie',
    album: 'Raid Mix',
    vibe: 'raid',
    bpm: 132,
    durationSec: 195,
    coverImage: '/cover3.jpg',
    liked: false,
    addedBy: 'ThirdPerson',
    synthProfile: 'raid-pulse',
    isCustom: true,
  },
];

test('formatTrackDuration formats seconds cleanly and clamps invalid values', () => {
  assert.equal(formatTrackDuration(0), '0:00');
  assert.equal(formatTrackDuration(65), '1:05');
  assert.equal(formatTrackDuration(196), '3:16');
  assert.equal(formatTrackDuration(-12), '0:00');
});

test('isValidAudioUrl accepts http/https, blob, and data:audio URLs and rejects invalid ones', () => {
  assert.equal(isValidAudioUrl('https://example.com/track.mp3'), true);
  assert.equal(isValidAudioUrl('blob:http://localhost:3000/abc-123'), true);
  assert.equal(isValidAudioUrl('data:audio/mpeg;base64,AAA'), true);
  assert.equal(isValidAudioUrl('javascript:alert(1)'), false);
  assert.equal(isValidAudioUrl('not-a-url'), false);
});

test('filterMusicTracks filters by vibe, favorites, custom, and search query', () => {
  assert.equal(filterMusicTracks(SAMPLE_TRACKS, 'all', '').length, 3);
  assert.equal(filterMusicTracks(SAMPLE_TRACKS, 'favorites', '').length, 1);
  assert.equal(filterMusicTracks(SAMPLE_TRACKS, 'custom', '').length, 1);
  assert.equal(filterMusicTracks(SAMPLE_TRACKS, 'synthwave', '').length, 1);
  assert.equal(filterMusicTracks(SAMPLE_TRACKS, 'all', 'kira').length, 1);
  assert.equal(filterMusicTracks(SAMPLE_TRACKS, 'lofi', 'boss').length, 0);
});

test('cycleRepeatMode cycles off -> all -> one -> off', () => {
  assert.equal(cycleRepeatMode('off'), 'all');
  assert.equal(cycleRepeatMode('all'), 'one');
  assert.equal(cycleRepeatMode('one'), 'off');
});

test('getNextTrackId prioritizes queue, respects repeat-one, shuffle, and end-of-list stop', () => {
  // Queue takes priority
  const queued = getNextTrackId(SAMPLE_TRACKS, 't1', ['t3', 't2'], {
    shuffle: false,
    repeat: 'all',
  });
  assert.equal(queued.nextTrackId, 't3');
  assert.deepEqual(queued.remainingQueue, ['t2']);

  // Repeat-one replays same track on track end
  const repeatOne = getNextTrackId(SAMPLE_TRACKS, 't2', ['t3'], {
    shuffle: false,
    repeat: 'one',
    fromTrackEnd: true,
  });
  assert.equal(repeatOne.nextTrackId, 't2');

  // Stop at end when repeat is off and triggered from track end
  const endStop = getNextTrackId(SAMPLE_TRACKS, 't3', [], {
    shuffle: false,
    repeat: 'off',
    fromTrackEnd: true,
  });
  assert.equal(endStop.nextTrackId, null);

  // Shuffle never picks same track when multiple tracks exist
  const shuffled = getNextTrackId(SAMPLE_TRACKS, 't1', [], {
    shuffle: true,
    repeat: 'all',
    randomFn: () => 0.9,
  });
  assert.equal(shuffled.nextTrackId, 't3');
});

test('getPreviousTrackAction restarts if > 3s else jumps to previous track with wrap', () => {
  const restart = getPreviousTrackAction(SAMPLE_TRACKS, 't2', 12);
  assert.equal(restart.action, 'restart');
  assert.equal(restart.trackId, 't2');

  const prev = getPreviousTrackAction(SAMPLE_TRACKS, 't1', 1);
  assert.equal(prev.action, 'switch');
  assert.equal(prev.trackId, 't3');
});

test('toggleQueueTrack adds and removes tracks cleanly', () => {
  assert.deepEqual(toggleQueueTrack(['t2'], 't3'), ['t2', 't3']);
  assert.deepEqual(toggleQueueTrack(['t2', 't3'], 't2'), ['t3']);
});

test('createCustomTrack sets sensible defaults for vibe BPM and metadata', () => {
  const custom = createCustomTrack({
    id: 'trk-custom-1',
    title: '  Squad Warmup  ',
    artist: '',
    vibe: 'raid',
    coverImage: '/cover.jpg',
    addedBy: 'TestPerson',
  });
  assert.equal(custom.title, 'Squad Warmup');
  assert.equal(custom.artist, 'Squad Upload');
  assert.equal(custom.bpm, 132);
  assert.equal(custom.isCustom, true);
});

test('queue helpers play next, remove, reorder and move without mutating input', () => {
  const queue = ['t2', 't3'];
  assert.deepEqual(playNextTrack(queue, 't3'), ['t3', 't2']);
  assert.deepEqual(playNextTrack(queue, 't1'), ['t1', 't2', 't3']);
  assert.deepEqual(removeQueueTrack(queue, 't2'), ['t3']);
  const reordered = reorderQueueTrack(['a', 'b', 'c'], 0, 2);
  assert.deepEqual(reordered, ['b', 'c', 'a']);
  assert.deepEqual(queue, ['t2', 't3']);
  assert.deepEqual(moveQueueTrack(['a', 'b', 'c'], 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moveQueueTrack(['a', 'b', 'c'], 2, 1), ['a', 'b', 'c']);
  assert.deepEqual(reorderQueueTrack(['a', 'b'], -1, 0), ['a', 'b']);
});

test('musicTrackFromJamendo maps library ids, permissions and licence metadata', () => {
  const raw: JamendoTrack = {
    id: 'jamendo-1545361',
    title: 'Master Beat inside Lofi',
    artist: 'Lysergic Tempo',
    artistId: '508810',
    album: 'Master Beat inside Lofi',
    albumId: '333509',
    durationSec: 264,
    coverImage: 'https://usercontent.jamendo.com?type=album&id=333509',
    releasedate: '2018-05-10',
    genres: ['lofi'],
    vibe: 'lofi',
    streamAllowed: true,
    streamUrl: 'https://prod-1.storage.jamendo.com/?trackid=1545361&format=mp32',
    downloadAllowed: false,
    downloadUrl: null,
    licenseCcurl: 'http://creativecommons.org/licenses/by-nc-nd/3.0/',
    nonCommercial: true,
    noDerivatives: true,
    shareAlike: false,
    shareUrl: null,
  };
  const track = musicTrackFromJamendo(raw, 'Tester', '/fallback.jpg');
  assert.equal(track.id, 'jamendo-1545361');
  assert.equal(track.source, 'jamendo');
  assert.equal(track.audioUrl, raw.streamUrl ?? undefined);
  assert.equal(track.nonCommercial, true);
  assert.equal(track.artistId, '508810');
  assert.equal(track.albumId, '333509');
  assert.equal(track.coverImage, raw.coverImage);

  const blocked = musicTrackFromJamendo(
    { ...raw, streamAllowed: false, streamUrl: null },
    'Tester',
    '/fallback.jpg'
  );
  assert.equal(blocked.audioUrl, undefined);
});

test('snapshotMusicTrack round-trips Jamendo tracks and drops unsafe streams', () => {
  const track: MusicTrack = {
    ...SAMPLE_TRACKS[2],
    id: 'jamendo-42',
    source: 'jamendo',
    artistId: '7',
    albumId: '9',
    nonCommercial: true,
    licenseCcurl: 'http://creativecommons.org/licenses/by-nc/4.0/',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=42&format=mp32',
  };
  const snapshot = snapshotMusicTrack(track);
  assert.equal(snapshot.id, 'jamendo-42');
  assert.equal(snapshot.streamUrl, track.audioUrl);
  assert.equal(snapshot.artistId, '7');
  assert.equal(snapshot.albumId, '9');
  const restored = musicTrackFromSnapshot(snapshot, 'Tester', '/fallback.jpg');
  assert.equal(restored.id, 'jamendo-42');
  assert.equal(restored.source, 'jamendo');
  assert.equal(restored.audioUrl, track.audioUrl);
  assert.equal(restored.nonCommercial, true);
  assert.equal(restored.coverImage, '/fallback.jpg');

  const unsafe = snapshotMusicTrack({ ...track, audioUrl: 'https://evil.example/?trackid=42' });
  assert.equal(unsafe.streamUrl, null);
  assert.equal(musicTrackFromSnapshot(unsafe, 'Tester', '/fallback.jpg').audioUrl, undefined);
});
