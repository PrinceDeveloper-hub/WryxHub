import test from 'node:test';
import assert from 'node:assert/strict';
import { initialsFor, ownDefaultZones } from './freshWorkspace';
import type { ZoneItem } from '../types';

function demoZone(id: string): ZoneItem {
  return {
    id,
    slug: id,
    name: id,
    icon: 'tag',
    iconColorClass: 'text-dark-primary',
    onlineMembers: 12,
    messageCount: 412,
    description: 'demo',
    visibility: 'public',
    createdBy: 'old-owner@example.com',
    members: [
      {
        id: 'user_1',
        name: 'Test Person',
        email: 'old-owner@example.com',
        role: 'Owner',
      },
    ],
  };
}

const ACCOUNT = { id: 'user_bbb', name: 'New Person', email: 'New.Person@Example.com' };

test('a fresh account owns its default zones instead of the demo cast', () => {
  const [zone] = ownDefaultZones([demoZone('general')], ACCOUNT);

  assert.equal(zone.createdBy, 'new.person@example.com');
  assert.equal(zone.members.length, 1);
  assert.equal(zone.members[0].email, 'new.person@example.com');
  assert.equal(zone.members[0].id, 'user_bbb');
  assert.equal(zone.members[0].role, 'Owner');
});

test('a fresh zone catalog carries no previous history', () => {
  const [zone] = ownDefaultZones([demoZone('general')], ACCOUNT);
  assert.equal(zone.messageCount, 0);
  assert.ok(!zone.members.some((member) => member.email === 'old-owner@example.com'));
});

test('initial badges come from the account name, falling back safely', () => {
  assert.equal(initialsFor('Test Person'), 'TP');
  assert.equal(initialsFor('  '), 'ME');
  assert.equal(initialsFor('member'), 'M');
});
