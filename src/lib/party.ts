import { invokeApi } from '@/lib/supabase/api';
import { useApiQuery } from '@/lib/supabase/live';
import { useAuth } from '@/lib/auth';
import { describePartyError } from '@/utils/party';
import type { PartyRole, PartyVisibility } from '../../shared/partyRules';

/**
 * Party client: imperative mutations plus reactive read hooks for the party
 * hub, room, overlay and chat. Actions call the `api` Edge Function (Clerk JWT
 * verified server-side); reads refresh through Supabase Realtime.
 */

export interface PartyActor {
  email?: string;
  name?: string;
  username?: string;
  avatarUrl?: string;
  ownerKey?: string;
}

export interface PartyActionResult {
  ok: boolean;
  message: string;
}

export interface PartySummary {
  externalId: string;
  name: string;
  description?: string;
  visibility: PartyVisibility;
  maxParticipants: number;
  status: 'live' | 'ended';
  hostUserId: string;
  hostName: string;
  createdAt: number;
  memberCount: number;
  onlineCount: number;
  joined: boolean;
  myRole: PartyRole | null;
}

export interface PartyMember {
  userId: string;
  name: string;
  email?: string;
  avatar?: string;
  initials?: string;
  role: PartyRole;
  status: 'active' | 'left' | 'removed';
  online: boolean;
  isSelf: boolean;
  joinedAt: number;
  lastSeenAt: number;
}

export interface PartyDetails extends PartySummary {
  hostEmail?: string;
  hostAvatar?: string;
  updatedAt: number;
  endedAt?: number;
  members: PartyMember[];
  callLive: boolean;
  canManage: boolean;
  canInvite: boolean;
  canLeave: boolean;
  canEnd: boolean;
  canTransfer: boolean;
}

export interface PartyInvitation {
  invitationId: string;
  partyExternalId: string;
  partyName: string;
  partyVisibility: PartyVisibility;
  inviterName: string;
  createdAt: number;
  expiresAt: number;
}

export interface PartyMessage {
  id: string;
  authorUserId: string;
  authorName: string;
  authorAvatar?: string;
  authorInitials?: string;
  text: string;
  createdAt: number;
  editedAt?: number;
  deletedAt?: number;
  canEdit: boolean;
  canDelete: boolean;
}

export interface CreatePartyInput {
  partyName: string;
  description?: string;
  visibility: PartyVisibility;
  maxMembers: number;
}

async function runPartyMutation<T extends PartyActionResult>(
  fn: string,
  args: Record<string, unknown>,
): Promise<T> {
  try {
    return await invokeApi<T>(fn, args, { timeoutMs: 8000 });
  } catch (error) {
    // Server rejections still surface as one readable line for the UI.
    return { ok: false, message: describePartyError(error) } as T;
  }
}

// ============ Imperative actions =================

export function createPartyAction(
  actor: PartyActor,
  input: CreatePartyInput
): Promise<PartyActionResult & { externalId?: string }> {
  return runPartyMutation('parties.createParty', {
    partyName: input.partyName,
    description: input.description,
    visibility: input.visibility,
    maxMembers: input.maxMembers,
    ...actor,
  });
}

export function joinPartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult & { externalId?: string; clientKey?: string }> {
  return runPartyMutation('parties.joinParty', { partyExternalId, ...actor });
}

export function leavePartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.leaveParty', { partyExternalId, ...actor });
}

export function heartbeatPartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.heartbeatParty', { partyExternalId, ...actor });
}

export function updatePartySettingsAction(
  actor: PartyActor,
  partyExternalId: string,
  input: { partyName: string; description?: string; visibility: PartyVisibility; maxMembers: number }
): Promise<PartyActionResult> {
  return runPartyMutation('parties.updatePartySettings', {
    partyExternalId,
    partyName: input.partyName,
    description: input.description,
    visibility: input.visibility,
    maxMembers: input.maxMembers,
    ...actor,
  });
}

export function setPartyMemberRoleAction(
  actor: PartyActor,
  partyExternalId: string,
  userId: string,
  role: 'admin' | 'member'
): Promise<PartyActionResult> {
  return runPartyMutation('parties.setPartyMemberRole', {
    partyExternalId,
    userId,
    role,
    ...actor,
  });
}

export function removePartyMemberAction(
  actor: PartyActor,
  partyExternalId: string,
  userId: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.removePartyMember', {
    partyExternalId,
    userId,
    ...actor,
  });
}

export function transferPartyOwnershipAction(
  actor: PartyActor,
  partyExternalId: string,
  userId: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.transferPartyOwnership', {
    partyExternalId,
    userId,
    ...actor,
  });
}

export function endPartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.endParty', { partyExternalId, ...actor });
}

export function invitePartyMemberAction(
  actor: PartyActor,
  partyExternalId: string,
  input: { inviteeUserId?: string; identifier?: string }
): Promise<PartyActionResult & { inviteeName?: string }> {
  return runPartyMutation('parties.invitePartyMember', {
    partyExternalId,
    inviteeUserId: input.inviteeUserId,
    identifier: input.identifier,
    ...actor,
  });
}

export function respondPartyInvitationAction(
  actor: PartyActor,
  invitationId: string,
  action: 'accept' | 'decline'
): Promise<PartyActionResult> {
  return runPartyMutation('parties.respondPartyInvitation', {
    invitationId,
    action,
    ...actor,
  });
}

export function sendPartyMessageAction(
  actor: PartyActor,
  partyExternalId: string,
  text: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.sendPartyMessage', {
    partyExternalId,
    text,
    ...actor,
  });
}

export function editPartyMessageAction(
  actor: PartyActor,
  partyExternalId: string,
  messageId: string,
  text: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.editPartyMessage', {
    partyExternalId,
    messageId,
    text,
    ...actor,
  });
}

export function deletePartyMessageAction(
  actor: PartyActor,
  partyExternalId: string,
  messageId: string
): Promise<PartyActionResult> {
  return runPartyMutation('parties.deletePartyMessage', {
    partyExternalId,
    messageId,
    ...actor,
  });
}

// ============ Identity + reactive queries =================

/**
 * The server-resolved actor for the signed-in account. Clerk identity wins
 * server-side; these fields are the local-demo fallback, exactly like the
 * crew/friend bridge.
 */
export function usePartyActor(): PartyActor | null {
  const { isSignedIn, user } = useAuth();
  if (!isSignedIn || !user) return null;
  return {
    email: user.email || undefined,
    name: user.name || undefined,
    username: user.username || undefined,
    avatarUrl: user.image || undefined,
    ownerKey: user.id || undefined,
  };
}

function actorArgs(actor: PartyActor | null) {
  return {
    email: actor?.email,
    name: actor?.name,
    username: actor?.username,
    avatarUrl: actor?.avatarUrl,
    ownerKey: actor?.ownerKey,
  };
}

const PARTY_TABLES = [
  'party_rooms',
  'party_members',
  'party_invitations',
  'party_messages',
  'call_rooms',
  'call_participants',
];

export function usePartyList(actor: PartyActor | null) {
  return useApiQuery<PartySummary[]>(
    actor ? 'parties.listParties' : null,
    actorArgs(actor),
    PARTY_TABLES,
  );
}

export function usePartyDetails(actor: PartyActor | null, partyExternalId: string | null) {
  return useApiQuery<PartyDetails | null>(
    actor && partyExternalId ? 'parties.getParty' : null,
    actor && partyExternalId ? { partyExternalId, ...actorArgs(actor) } : {},
    PARTY_TABLES,
  );
}

export function usePartyInvitations(actor: PartyActor | null) {
  return useApiQuery<PartyInvitation[]>(
    actor ? 'parties.listPartyInvitations' : null,
    actorArgs(actor),
    PARTY_TABLES,
  );
}

export function usePartyMessages(actor: PartyActor | null, partyExternalId: string | null) {
  return useApiQuery<PartyMessage[]>(
    actor && partyExternalId ? 'parties.listPartyMessages' : null,
    actor && partyExternalId ? { partyExternalId, ...actorArgs(actor) } : {},
    PARTY_TABLES,
  );
}
