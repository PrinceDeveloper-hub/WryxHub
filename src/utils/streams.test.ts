import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canJoinStream,
  clipStateLabel,
  describeStreamError,
  formatDurationLabel,
  isPlayableClip,
  normalizeStreamRoom,
  type StreamRoom,
} from './streams';

function stream(overrides: Partial<StreamRoom> = {}): StreamRoom {
  return {
    id: 'r1',
    externalId: 'ext1',
    title: 'Test stream',
    description: '',
    category: 'general',
    status: 'live',
    startedBy: 'u1',
    startedByName: 'Alice',
    startedByEmail: 'alice@example.com',
    startedAt: 1_000,
    endedAt: null,
    viewerCount: 1,
    maxViewers: 20,
    thumbnailUrl: null,
    clientKey: 'stream-ext1',
    webrtcRoomName: 'wryxhub-stream-stream-ext1',
    recordingEnabled: false,
    recordingPeerId: null,
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides,
  };
}

test('canJoinStream allows a live, empty slot', () => {
  assert.equal(
    canJoinStream({ status: 'live', joined: false, viewerCount: 19, maxViewers: 20 }),
    true,
  );
});

test('canJoinStream blocks at capacity (20/20)', () => {
  assert.equal(
    canJoinStream({ status: 'live', joined: false, viewerCount: 20, maxViewers: 20 }),
    false,
  );
});

test('canJoinStream blocks non-live and already-joined viewers', () => {
  assert.equal(
    canJoinStream({ status: 'ended', joined: false, viewerCount: 0, maxViewers: 20 }),
    false,
  );
  assert.equal(
    canJoinStream({ status: 'live', joined: true, viewerCount: 0, maxViewers: 20 }),
    false,
  );
});

test('describeStreamError extracts readable server messages including capacity', () => {
  assert.equal(
    describeStreamError(new Error('This stream is at capacity (20 viewers). Try again later.')),
    'This stream is at capacity (20 viewers). Try again later.',
  );
  assert.equal(describeStreamError('boom'), 'boom');
  assert.equal(describeStreamError(null), 'Something went wrong.');
});

test('clipStateLabel maps server states and falls back to Queued', () => {
  assert.equal(clipStateLabel('Published'), 'Published');
  assert.equal(clipStateLabel('Processing'), 'Processing');
  assert.equal(clipStateLabel('Uploading'), 'Uploading');
  assert.equal(clipStateLabel('Failed'), 'Failed');
  assert.equal(clipStateLabel('Queued'), 'Queued');
  assert.equal(clipStateLabel('unknown'), 'Queued');
});

test('isPlayableClip requires Published and a video URL', () => {
  assert.equal(isPlayableClip({ state: 'Published', videoUrl: 'b2://v.mp4' }), true);
  assert.equal(isPlayableClip({ state: 'Published', videoUrl: null }), false);
  assert.equal(isPlayableClip({ state: 'Processing', videoUrl: 'b2://v.mp4' }), false);
});

test('formatDurationLabel renders mm:ss and h:mm:ss', () => {
  assert.equal(formatDurationLabel(0), '0:00');
  assert.equal(formatDurationLabel(65), '1:05');
  assert.equal(formatDurationLabel(3600), '1:00:00');
  assert.equal(formatDurationLabel(NaN), '0:00');
});

test('normalizeStreamRoom tolerates partial and numeric strings', () => {
  const room = normalizeStreamRoom({
    id: 'r1',
    externalId: 'ext1',
    status: 'live',
    viewerCount: '3',
    maxViewers: 20,
    endedAt: null,
  });
  assert.equal(room.viewerCount, 3);
  assert.equal(room.maxViewers, 20);
  assert.equal(room.status, 'live');
  assert.equal(room.endedAt, null);
});

test('normalizeStreamRoom defaults maxViewers when missing/zero', () => {
  const room = normalizeStreamRoom({ id: 'r1', externalId: 'e', status: 'ended', maxViewers: 0 });
  assert.equal(room.maxViewers, 20);
});

test('a stream with 20 viewers rejects the 21st join (capacity)', () => {
  const full = stream({ viewerCount: 20 });
  assert.equal(canJoinStream({ status: full.status, joined: false, viewerCount: full.viewerCount, maxViewers: full.maxViewers }), false);
});

test('a stream with 19 viewers accepts one more (boundary)', () => {
  const nearFull = stream({ viewerCount: 19 });
  assert.equal(canJoinStream({ status: nearFull.status, joined: false, viewerCount: nearFull.viewerCount, maxViewers: nearFull.maxViewers }), true);
});
