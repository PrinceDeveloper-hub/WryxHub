import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CREW_PRESENCE_TTL_MS,
  canChangeCrewMemberRole,
  canDeleteCrew,
  canInviteToCrew,
  canLeaveCrew,
  canManageCrew,
  canRemoveCrewMember,
  canTransferCrewOwnership,
  generateCrewExternalId,
  hasCrewCapacity,
  isCrewPresenceFresh,
  validateCrewCapacity,
  validateCrewChannelName,
  validateCrewDescription,
  validateCrewName,
  validateCrewVisibility,
} from '../../shared/crewRules';

test('crew name, description, visibility and capacity validation', () => {
  assert.match(String(validateCrewName('')), /Enter a crew name/);
  assert.match(String(validateCrewName('a')), /at least/);
  assert.equal(validateCrewName('Night Owls'), null);
  assert.match(String(validateCrewDescription('x'.repeat(501))), /at most/);
  assert.equal(validateCrewVisibility('public'), null);
  assert.equal(validateCrewVisibility('private'), null);
  assert.match(String(validateCrewVisibility('secret')), /public or private/);
  assert.match(String(validateCrewCapacity(1)), /at least/);
  assert.match(String(validateCrewCapacity(2.5)), /whole number/);
  assert.equal(validateCrewCapacity(50), null);
});

test('channel names are validated and normalized by callers', () => {
  assert.match(String(validateCrewChannelName('')), /Enter a channel/);
  assert.equal(validateCrewChannelName('scrim-prep'), null);
  assert.match(String(validateCrewChannelName('bad#name')), /letters, numbers/);
});

test('capacity check only allows joins below the limit', () => {
  assert.equal(hasCrewCapacity(4, 5), true);
  assert.equal(hasCrewCapacity(5, 5), false);
  assert.equal(hasCrewCapacity(6, 5), false);
});

test('owner and admin permissions are enforced by role rules', () => {
  assert.equal(canManageCrew('owner'), true);
  assert.equal(canManageCrew('admin'), true);
  assert.equal(canManageCrew('member'), false);
  assert.equal(canManageCrew(null), false);

  assert.equal(canInviteToCrew('owner', false), true);
  assert.equal(canInviteToCrew('admin', false), true);
  assert.equal(canInviteToCrew('member', true), true);
  assert.equal(canInviteToCrew('member', false), false);
  assert.equal(canInviteToCrew(null, true), false);

  assert.equal(canChangeCrewMemberRole('owner'), true);
  assert.equal(canChangeCrewMemberRole('admin'), false);
  assert.equal(canDeleteCrew('owner', false), true);
  assert.equal(canDeleteCrew('owner', true), false);
  assert.equal(canDeleteCrew('admin', false), false);
  assert.equal(canTransferCrewOwnership('owner', false), true);
  assert.equal(canTransferCrewOwnership('owner', true), false);
  assert.equal(canTransferCrewOwnership('admin', false), false);
});

test('member removal and leaving obey owner, admin and default crew rules', () => {
  const base = {
    actorRole: 'owner' as const,
    targetRole: 'member' as const,
    actorId: 'u1',
    targetId: 'u2',
    isDefault: false,
  };
  assert.equal(canRemoveCrewMember(base), true);
  assert.equal(canRemoveCrewMember({ ...base, targetRole: 'owner' }), false);
  assert.equal(canRemoveCrewMember({ ...base, actorId: 'u1', targetId: 'u1' }), false);
  assert.equal(canRemoveCrewMember({ ...base, isDefault: true }), false);
  assert.equal(
    canRemoveCrewMember({ ...base, actorRole: 'admin', targetRole: 'admin' }),
    false,
  );
  assert.equal(
    canRemoveCrewMember({ ...base, actorRole: 'admin', targetRole: 'member' }),
    true,
  );
  assert.equal(canRemoveCrewMember({ ...base, actorRole: 'member' }), false);

  assert.equal(canLeaveCrew({ role: 'member', isDefault: false, isOwner: false }), true);
  assert.equal(canLeaveCrew({ role: 'owner', isDefault: false, isOwner: true }), false);
  assert.equal(canLeaveCrew({ role: 'member', isDefault: true, isOwner: false }), false);
  assert.equal(canLeaveCrew({ role: null, isDefault: false, isOwner: false }), false);
});

test('presence is fresh only inside the heartbeat TTL', () => {
  const now = 10_000_000;
  assert.equal(isCrewPresenceFresh(now - 1_000, now), true);
  assert.equal(isCrewPresenceFresh(now - CREW_PRESENCE_TTL_MS, now), false);
  assert.equal(isCrewPresenceFresh(undefined, now), false);
});

test('generated crew ids are stable, prefixed and unique enough', () => {
  const a = generateCrewExternalId(1000, 0.123456);
  const b = generateCrewExternalId(1000, 0.654321);
  assert.match(a, /^crew-/);
  assert.notEqual(a, b);
});
