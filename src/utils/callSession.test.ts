import test from 'node:test';
import assert from 'node:assert/strict';
import {
  callElapsedSeconds,
  sameCallSession,
  selectPipStream,
  type CallSessionConfig,
  type StreamLike,
} from './callSession';

function session(overrides: Partial<CallSessionConfig> = {}): CallSessionConfig {
  return {
    clientKey: 'call-1',
    configured: true,
    kind: 'voice',
    callerName: 'Ada',
    callerEmail: 'ada@example.com',
    selfId: 'p-1',
    participants: [{ id: 'p-2', name: 'Grace', status: 'joined', isMuted: false }],
    iceServers: [{ urls: 'stun:stun.example.com:3478' }],
    startWithAudioMuted: false,
    startWithVideoMuted: true,
    timerRunning: true,
    screen: 'direct-call',
    title: 'Ada / Grace',
    ...overrides,
  };
}

test('sameCallSession ignores re-renders but detects every peer-relevant change', () => {
  const original = session();
  assert.equal(sameCallSession(original, session()), true);
  assert.equal(sameCallSession(null, original), false);
  assert.equal(sameCallSession(original, session({ clientKey: 'call-2' })), false);
  assert.equal(sameCallSession(original, session({ kind: 'video' })), false);
  assert.equal(sameCallSession(original, session({ screen: 'video-call' })), false);
  assert.equal(sameCallSession(original, session({ startWithAudioMuted: true })), false);
  assert.equal(sameCallSession(original, session({ timerRunning: false })), false);
  assert.equal(sameCallSession(original, session({ configured: false })), false);
  assert.equal(sameCallSession(original, session({ callerName: 'Someone' })), false);
  assert.equal(
    sameCallSession(original, session({ iceServers: [{ urls: 'turn:turn.example.com' }] })),
    false
  );
  assert.equal(
    sameCallSession(
      original,
      session({ participants: [{ id: 'p-2', name: 'Grace', status: 'joined', isMuted: true }] })
    ),
    false
  );
  assert.equal(sameCallSession(original, session({ participants: [] })), false);
});

test('callElapsedSeconds is based on wall clock, not tick count', () => {
  assert.equal(callElapsedSeconds(null), 0);
  assert.equal(callElapsedSeconds(1000, 1000), 0);
  assert.equal(callElapsedSeconds(1000, 4500), 3);
  assert.equal(callElapsedSeconds(5000, 1000), 0);
  assert.equal(callElapsedSeconds(Number.NaN, 1000), 0);
});

function stream(video: 'live' | 'ended' | null, audio: 'live' | 'ended' | null = 'live'): StreamLike {
  return {
    getVideoTracks: () => (video ? [{ readyState: video, enabled: true }] : []),
    getAudioTracks: () => (audio ? [{ readyState: audio, enabled: true }] : []),
  };
}

test('selectPipStream prefers live video, then live audio, then any stream', () => {
  assert.equal(selectPipStream(new Map()), null);
  const voice = stream(null, 'live');
  const video = stream('live', 'live');
  const ended = stream('ended', 'ended');
  assert.deepEqual(selectPipStream(new Map([['voice', voice], ['video', video]])), {
    peerId: 'video',
    stream: video,
  });
  assert.deepEqual(selectPipStream(new Map([['voice', voice], ['ended', ended]]), 'ended'), {
    peerId: 'voice',
    stream: voice,
  });
  assert.deepEqual(selectPipStream(new Map([['ended', ended]])), {
    peerId: 'ended',
    stream: ended,
  });
});

test('selectPipStream honours the preferred peer when it has video', () => {
  const preferred = stream('live');
  const other = stream('live');
  assert.deepEqual(
    selectPipStream(new Map([['other', other], ['preferred', preferred]]), 'preferred'),
    { peerId: 'preferred', stream: preferred }
  );
});
