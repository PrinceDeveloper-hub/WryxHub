import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveParticipant } from '../../shared/participantResolver';
import { shouldDeleteSignal, SIGNAL_PROCESSED_GRACE_MS } from '../../shared/signalRetention';
import {
  AUDIO_PLAY_TIMEOUT_MS,
  audioDirectionsFromSdp,
  selectRemoteAudioEntries,
  shouldShowAudioUnlockAfterTimeout,
} from './callMedia';

test('participant resolver prefers exact email over exact name', () => {
  const participants = [
    { _id: 'p1', name: 'Alex', email: 'other@example.com', status: 'joined' },
    { _id: 'p2', name: 'Alex', email: 'alex@example.com', status: 'joined' },
  ];
  const match = resolveParticipant(participants, { name: 'Alex', email: 'Alex@Example.com' });
  assert.equal(match?._id, 'p2');
});

test('participant resolver is deterministic and prefers active rows', () => {
  const participants = [
    { _id: 'b', name: 'Sam', email: 'sam@example.com', status: 'left' },
    { _id: 'a', name: 'Sam', email: 'sam@example.com', status: 'joined' },
    { _id: 'c', name: 'Sam', email: 'sam@example.com', status: 'invited' },
  ];
  const first = resolveParticipant(participants, { name: 'Sam', email: 'sam@example.com' });
  assert.equal(first?._id, 'a');
  const reversed = resolveParticipant([...participants].reverse(), {
    name: 'Sam',
    email: 'sam@example.com',
  });
  assert.equal(reversed?._id, 'a');
});

test('participant resolver falls back to exact name then email local part', () => {
  const byName = resolveParticipant(
    [{ _id: 'p1', name: 'Jordan', email: 'jordan@example.com', status: 'joined' }],
    { name: 'Jordan' }
  );
  assert.equal(byName?._id, 'p1');
  const byLocalPart = resolveParticipant(
    [{ _id: 'p2', name: 'jordan', email: 'someone@example.com', status: 'invited' }],
    { name: 'Different', email: 'jordan@example.com' }
  );
  assert.equal(byLocalPart?._id, 'p2');
  assert.equal(resolveParticipant([], { name: 'Nobody' }), null);
});

test('signal retention never deletes unprocessed signals of a live call', () => {
  const now = 10_000_000;
  assert.equal(
    shouldDeleteSignal({ createdAt: now - 10 * 60 * 1000 }, 'live', now),
    false
  );
  assert.equal(
    shouldDeleteSignal({ createdAt: now - 10 * 60 * 1000 }, 'ringing', now),
    false
  );
  assert.equal(
    shouldDeleteSignal({ createdAt: now - 10 * 60 * 1000, processedAt: null }, 'live', now),
    false
  );
});

test('signal retention deletes processed signals after grace and all signals when ended', () => {
  const now = 10_000_000;
  assert.equal(
    shouldDeleteSignal({ createdAt: now - 60_000, processedAt: now - SIGNAL_PROCESSED_GRACE_MS }, 'live', now),
    true
  );
  assert.equal(
    shouldDeleteSignal({ createdAt: now - 60_000, processedAt: now - 1000 }, 'live', now),
    false
  );
  assert.equal(
    shouldDeleteSignal({ createdAt: now - 10 * 60 * 1000 }, 'ended', now),
    true
  );
});

test('audio unlock shows after the three-second timeout when playing has not fired', () => {
  assert.equal(AUDIO_PLAY_TIMEOUT_MS, 3000);
  assert.equal(
    shouldShowAudioUnlockAfterTimeout({
      hasLiveAudio: true,
      hasFiredPlaying: false,
      elapsedMs: 2999,
    }),
    false
  );
  assert.equal(
    shouldShowAudioUnlockAfterTimeout({
      hasLiveAudio: true,
      hasFiredPlaying: false,
      elapsedMs: 3000,
    }),
    true
  );
  assert.equal(
    shouldShowAudioUnlockAfterTimeout({
      hasLiveAudio: true,
      hasFiredPlaying: true,
      elapsedMs: 5000,
    }),
    false
  );
  assert.equal(
    shouldShowAudioUnlockAfterTimeout({
      hasLiveAudio: false,
      hasFiredPlaying: false,
      elapsedMs: 5000,
    }),
    false
  );
});

test('remote audio selection includes every received stream regardless of roster status', () => {
  const joinedStream = { id: 's1' } as unknown as MediaStream;
  const invitedStream = { id: 's2' } as unknown as MediaStream;
  const unlistedStream = { id: 's3' } as unknown as MediaStream;
  const streams = new Map<string, MediaStream>([
    ['p1', joinedStream],
    ['p2', invitedStream],
    ['p3', unlistedStream],
  ]);
  const entries = selectRemoteAudioEntries(streams, [
    { id: 'p1', name: 'Alex', status: 'joined' },
    { id: 'p2', name: 'Sam', status: 'invited' },
    { id: 'p3', name: 'Lee', status: 'left' },
  ]);
  assert.deepEqual(
    entries.map((entry) => [entry.peerId, entry.name]),
    [
      ['p1', 'Alex'],
      ['p2', 'Sam'],
      ['p3', 'Lee'],
    ]
  );
  assert.equal(entries[1].stream, invitedStream);
  assert.equal(entries[2].stream, unlistedStream);
});

test('audio SDP direction parser finds audio m-line direction', () => {
  const sdp = [
    'v=0',
    'm=video 9 UDP/TLS/RTP/SAVPF 96',
    'a=sendonly',
    'm=audio 9 UDP/TLS/RTP/SAVPF 111',
    'a=sendrecv',
    'a=rtpmap:111 opus/48000/2',
  ].join('\r\n');
  assert.deepEqual(audioDirectionsFromSdp(sdp), ['sendrecv']);
  assert.deepEqual(audioDirectionsFromSdp(''), []);
});
