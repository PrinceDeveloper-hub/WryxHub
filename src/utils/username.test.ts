import test from 'node:test';
import assert from 'node:assert/strict';
import { isUserOnline, presenceLabel, resolvePresence } from './username';

const NOW = 1_700_000_000_000;
const HOUR = 3_600_000;

test('a fresh heartbeat keeps the account online', () => {
  assert.deepEqual(resolvePresence('online', NOW - 10_000, NOW), {
    status: 'online',
    label: 'Online',
  });
  assert.equal(isUserOnline({ status: 'online', lastSeenAt: NOW - 25_000 }, NOW), true);
});

test('a stale cached online row demotes to offline with its last-seen time', () => {
  // Regression guard: a crashed tab leaves status "online" on the row; no
  // surface may show a green dot eight hours after the last heartbeat.
  assert.deepEqual(resolvePresence('online', NOW - 8 * HOUR, NOW), {
    status: 'offline',
    label: 'Last seen 8h ago',
  });
  assert.equal(isUserOnline({ status: 'online', lastSeenAt: NOW - 8 * HOUR }, NOW), false);
});

test('stale idle and dnd rows demote too', () => {
  assert.equal(resolvePresence('idle', NOW - 60_000, NOW).status, 'offline');
  assert.equal(resolvePresence('dnd', NOW - 2 * HOUR, NOW).status, 'offline');
});

test('rows without lastSeenAt keep their explicit status', () => {
  assert.equal(resolvePresence('online', undefined, NOW).status, 'online');
  assert.equal(resolvePresence('idle', undefined, NOW).status, 'idle');
  assert.equal(resolvePresence('offline', undefined, NOW).label, 'Offline');
});

test('last-seen labels bucket correctly for offline rows', () => {
  assert.equal(resolvePresence('offline', NOW - 20_000, NOW).label, 'Last seen just now');
  assert.equal(resolvePresence('offline', NOW - 5 * 60_000, NOW).label, 'Last seen 5m ago');
  assert.equal(resolvePresence('offline', NOW - 3 * HOUR, NOW).label, 'Last seen 3h ago');
  assert.equal(resolvePresence('offline', NOW - 2 * 24 * HOUR, NOW).label, 'Last seen 2d ago');
});

test('presenceLabel stays in sync with resolvePresence', () => {
  assert.equal(presenceLabel('online', NOW - 10_000, NOW), 'Online');
  assert.equal(presenceLabel('online', NOW - 8 * HOUR, NOW), 'Last seen 8h ago');
  assert.equal(presenceLabel(undefined, undefined, NOW), 'Offline');
});

test('isUserOnline is false for empty and offline profiles', () => {
  assert.equal(isUserOnline({}, NOW), false);
  assert.equal(isUserOnline({ status: 'offline', lastSeenAt: NOW - 10_000 }, NOW), false);
});
