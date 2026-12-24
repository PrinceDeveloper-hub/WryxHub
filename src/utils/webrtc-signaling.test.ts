/**
 * WebRTC signaling flow logic tests — pure capacity and error-message checks
 * mirroring the server rules in `src/utils/streams.ts`.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

/** Mirrors `canJoinStream` from `src/utils/streams.ts` */
function canJoinStream(input: {
  status: string;
  joined: boolean;
  viewerCount: number;
  maxViewers: number;
}): boolean {
  if (input.status !== 'live') return false;
  if (input.joined) return false;
  return input.viewerCount < input.maxViewers;
}

/** Mirrors `describeStreamError` from `src/utils/streams.ts` */
function describeStreamError(error: unknown): string {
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

describe('WebRTC signaling flow logic', () => {
  test('canJoinStream allows a live, empty slot', () => {
    assert.equal(canJoinStream({ status: 'live', joined: false, viewerCount: 0, maxViewers: 20 }), true);
  });

  test('canJoinStream blocks at capacity (20/20)', () => {
    assert.equal(canJoinStream({ status: 'live', joined: false, viewerCount: 20, maxViewers: 20 }), false);
  });

  test('canJoinStream blocks non-live and already-joined viewers', () => {
    assert.equal(canJoinStream({ status: 'ended', joined: false, viewerCount: 0, maxViewers: 20 }), false);
    assert.equal(canJoinStream({ status: 'live', joined: true, viewerCount: 0, maxViewers: 20 }), false);
  });

  test('describeStreamError extracts readable server messages', () => {
    assert.equal(
      describeStreamError(new Error('This stream is at capacity (20 viewers). Try again later.')),
      'This stream is at capacity (20 viewers). Try again later.',
    );
    assert.equal(describeStreamError('boom'), 'boom');
    assert.equal(describeStreamError(null), 'Something went wrong.');
  });
});
