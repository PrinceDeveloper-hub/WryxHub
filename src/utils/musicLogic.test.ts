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
  toggleQueueTrack,
} from './musicLogic';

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
