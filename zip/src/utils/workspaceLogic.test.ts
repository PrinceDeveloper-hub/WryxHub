import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countUnreadInbox,
  createZoneRecord,
  filterChannelMessages,
  formatCallTimer,
  formatSeconds,
  removeZoneSafely,
  toggleMessageReaction,
} from './workspaceLogic';
import { INITIAL_INBOX, INITIAL_MESSAGES, INITIAL_ZONES } from '../data/mockData';

test('formatSeconds formats replay timestamps accurately and clamps negatives', () => {
  assert.equal(formatSeconds(0), '00:00');
  assert.equal(formatSeconds(192), '03:12');
  assert.equal(formatSeconds(494.9), '08:14');
  assert.equal(formatSeconds(-5), '00:00');
});

test('formatCallTimer formats HH:MM:SS cleanly', () => {
  assert.equal(formatCallTimer(24 * 60 + 18), '00:24:18');
  assert.equal(formatCallTimer(3661), '01:01:01');
  assert.equal(formatCallTimer(-10), '00:00:00');
});

test('createZoneRecord creates deterministic slug and fallback description', () => {
  const z = createZoneRecord('Esports Scrims', 'sports_esports', '', '402');
  assert.equal(z.id, 'esports-scrims-402');
  assert.equal(z.name, 'Esports Scrims');
  assert.equal(z.description, 'Collaborative space for Esports Scrims.');
  assert.equal(z.shieldOn, true);
});

test('removeZoneSafely protects general zone and resets activeZoneId if removed', () => {
  const protectedResult = removeZoneSafely(INITIAL_ZONES, 'general', 'general');
  assert.equal(protectedResult.zones.length, INITIAL_ZONES.length);

  const removedActive = removeZoneSafely(INITIAL_ZONES, 'gaming', 'gaming');
  assert.equal(removedActive.zones.length, INITIAL_ZONES.length - 1);
  assert.equal(removedActive.activeZoneId, 'general');
});

test('filterChannelMessages filters by zone, channel, and search query', () => {
  const generalMsgs = filterChannelMessages(INITIAL_MESSAGES, 'general', 'general', '');
  assert.equal(generalMsgs.length, 4);

  const meetingMatch = filterChannelMessages(INITIAL_MESSAGES, 'general', 'general', 'Meeting');
  assert.equal(meetingMatch.length, 1);
  assert.equal(meetingMatch[0].id, 'm3');
});

test('toggleMessageReaction increments and decrements counts accurately', () => {
  const toggled = toggleMessageReaction(INITIAL_MESSAGES, 'm1', 'r1');
  const m1 = toggled.find((m) => m.id === 'm1');
  assert.equal(m1?.reactions[0].reacted, true);
  assert.equal(m1?.reactions[0].count, 9);

  const untoggled = toggleMessageReaction(toggled, 'm1', 'r1');
  const m1Again = untoggled.find((m) => m.id === 'm1');
  assert.equal(m1Again?.reactions[0].reacted, false);
  assert.equal(m1Again?.reactions[0].count, 8);
});

test('countUnreadInbox counts unread messages accurately', () => {
  assert.equal(countUnreadInbox(INITIAL_INBOX), 3);
});
