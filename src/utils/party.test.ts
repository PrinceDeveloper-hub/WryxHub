import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describePartyError,
  formatPartyClock,
  groupPartyMessages,
  canJoinPartyCard,
  partyInitials,
  partyPresenceSummary,
  type PartyMessageLike,
} from './party';

function message(overrides: Partial<PartyMessageLike> = {}): PartyMessageLike {
  return {
    id: overrides.id ?? 'm1',
    authorUserId: overrides.authorUserId ?? 'u1',
    authorName: overrides.authorName ?? 'Alice',
    text: overrides.text ?? 'hello',
    createdAt: overrides.createdAt ?? 1_000,
    ...overrides,
  };
}

test('groupPartyMessages merges consecutive messages from the same author', () => {
  const groups = groupPartyMessages([
    message({ id: 'a', createdAt: 1_000 }),
    message({ id: 'b', createdAt: 30_000 }),
    message({ id: 'c', createdAt: 60_000, authorUserId: 'u2', authorName: 'Bob' }),
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].messages.length, 2);
  assert.equal(groups[1].messages.length, 1);
  assert.equal(groups[0].key, 'a');
});

test('groupPartyMessages splits authors outside the group window', () => {
  const groups = groupPartyMessages([
    message({ id: 'a', createdAt: 0 }),
    message({ id: 'b', createdAt: 6 * 60 * 1000 }),
  ]);
  assert.equal(groups.length, 2);
});

test('groupPartyMessages never merges deleted placeholders with live messages', () => {
  const groups = groupPartyMessages([
    message({ id: 'a', createdAt: 0, deletedAt: 5 }),
    message({ id: 'b', createdAt: 1_000 }),
  ]);
  assert.equal(groups.length, 2);
});

test('groupPartyMessages handles an empty list', () => {
  assert.deepEqual(groupPartyMessages([]), []);
});

test('partyInitials builds up to two uppercase initials', () => {
  assert.equal(partyInitials('Trish Okafor'), 'TO');
  assert.equal(partyInitials('alice'), 'A');
  assert.equal(partyInitials(''), '');
  assert.equal(partyInitials(undefined), '');
});

test('formatPartyClock renders a 12-hour local clock', () => {
  const label = formatPartyClock(new Date(2026, 0, 1, 13, 5).getTime());
  assert.equal(label, '1:05 PM');
  const morning = formatPartyClock(new Date(2026, 0, 1, 0, 30).getTime());
  assert.equal(morning, '12:30 AM');
});

test('partyPresenceSummary reports online over capacity', () => {
  assert.equal(
    partyPresenceSummary({ onlineCount: 3, memberCount: 5, maxParticipants: 6 }),
    '3/6 online'
  );
  assert.equal(
    partyPresenceSummary({ onlineCount: 0, memberCount: 0, maxParticipants: 8 }),
    '0/8 online'
  );
});

test('describePartyError extracts readable server messages', () => {
  assert.equal(describePartyError(new Error('This party is full.')), 'This party is full.');
  assert.equal(describePartyError('boom'), 'boom');
  assert.equal(describePartyError(null), 'Something went wrong.');
  assert.equal(describePartyError(undefined), 'Something went wrong.');
  const nested = describePartyError(
    new Error('Uncaught error at function: This party is private.')
  );
  assert.equal(nested, 'This party is private.');
});

test('canJoinPartyCard blocks full, joined and ended parties', () => {
  assert.equal(
    canJoinPartyCard({ status: 'live', joined: false, memberCount: 2, maxParticipants: 6 }),
    true
  );
  assert.equal(
    canJoinPartyCard({ status: 'live', joined: true, memberCount: 2, maxParticipants: 6 }),
    false
  );
  assert.equal(
    canJoinPartyCard({ status: 'live', joined: false, memberCount: 6, maxParticipants: 6 }),
    false
  );
  assert.equal(
    canJoinPartyCard({ status: 'ended', joined: false, memberCount: 1, maxParticipants: 6 }),
    false
  );
});