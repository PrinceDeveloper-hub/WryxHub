import { useQuery } from 'convex/react';
import { convexClient } from '@/lib/convexClient';
import { api } from '../../convex/_generated/api';
import { useAuth } from '@/lib/auth';
import { describePartyError } from '@/utils/party';
import type { PartyRole, PartyVisibility } from '../../shared/partyRules';

/**
 * Party client: imperative mutations (like `lib/webrtc/signaling.ts`, usable
 * from anywhere with a Convex client) plus reactive read hooks for the party
 * hub, room, overlay and chat. Query hooks require a mounted Convex provider —
 * render the components that use them only when `backend.enabled` is true.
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

function requireClient() {
  if (!convexClient) {
    throw new Error('Parties need a live Convex deployment (VITE_CONVEX_URL).');
  }
  return convexClient;
}

async function runPartyMutation<T extends PartyActionResult>(
  fn: (client: NonNullable<typeof convexClient>) => Promise<T>
): Promise<T> {
  const client = requireClient();
  try {
    return await fn(client);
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
  return runPartyMutation((client) =>
    client.mutation(api.parties.createParty, {
      partyName: input.partyName,
      description: input.description,
      visibility: input.visibility,
      maxMembers: input.maxMembers,
      ...actor,
    })
  );
}

export function joinPartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult & { externalId?: string; clientKey?: string }> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.joinParty, { partyExternalId, ...actor })
  );
}

export function leavePartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.leaveParty, { partyExternalId, ...actor })
  );
}

export function heartbeatPartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.heartbeatParty, { partyExternalId, ...actor })
  );
}

export function updatePartySettingsAction(
  actor: PartyActor,
  partyExternalId: string,
  input: { partyName: string; description?: string; visibility: PartyVisibility; maxMembers: number }
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.updatePartySettings, {
      partyExternalId,
      partyName: input.partyName,
      description: input.description,
      visibility: input.visibility,
      maxMembers: input.maxMembers,
      ...actor,
    })
  );
}

export function setPartyMemberRoleAction(
  actor: PartyActor,
  partyExternalId: string,
  userId: string,
  role: 'admin' | 'member'
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.setPartyMemberRole, {
      partyExternalId,
      userId,
      role,
      ...actor,
    })
  );
}

export function removePartyMemberAction(
  actor: PartyActor,
  partyExternalId: string,
  userId: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.removePartyMember, {
      partyExternalId,
      userId,
      ...actor,
    })
  );
}

export function transferPartyOwnershipAction(
  actor: PartyActor,
  partyExternalId: string,
  userId: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.transferPartyOwnership, {
      partyExternalId,
      userId,
      ...actor,
    })
  );
}

export function endPartyAction(
  actor: PartyActor,
  partyExternalId: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.endParty, { partyExternalId, ...actor })
  );
}

export function invitePartyMemberAction(
  actor: PartyActor,
  partyExternalId: string,
  input: { inviteeUserId?: string; identifier?: string }
): Promise<PartyActionResult & { inviteeName?: string }> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.invitePartyMember, {
      partyExternalId,
      inviteeUserId: input.inviteeUserId,
      identifier: input.identifier,
      ...actor,
    })
  );
}

export function respondPartyInvitationAction(
  actor: PartyActor,
  invitationId: string,
  action: 'accept' | 'decline'
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.respondPartyInvitation, {
      invitationId,
      action,
      ...actor,
    })
  );
}

export function sendPartyMessageAction(
  actor: PartyActor,
  partyExternalId: string,
  text: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.sendPartyMessage, {
      partyExternalId,
      text,
      ...actor,
    })
  );
}

export function editPartyMessageAction(
  actor: PartyActor,
  partyExternalId: string,
  messageId: string,
  text: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.editPartyMessage, {
      partyExternalId,
      messageId,
      text,
      ...actor,
    })
  );
}

export function deletePartyMessageAction(
  actor: PartyActor,
  partyExternalId: string,
  messageId: string
): Promise<PartyActionResult> {
  return runPartyMutation((client) =>
    client.mutation(api.parties.deletePartyMessage, {
      partyExternalId,
      messageId,
      ...actor,
    })
  );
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

export function usePartyList(actor: PartyActor | null) {
  return useQuery(api.parties.listParties, actorArgs(actor));
}

export function usePartyDetails(actor: PartyActor | null, partyExternalId: string | null) {
  return useQuery(
    api.parties.getParty,
    actor && partyExternalId
      ? { partyExternalId, ...actorArgs(actor) }
      : 'skip'
  );
}

export function usePartyInvitations(actor: PartyActor | null) {
  return useQuery(api.parties.listPartyInvitations, actorArgs(actor));
}

export function usePartyMessages(actor: PartyActor | null, partyExternalId: string | null) {
  return useQuery(
    api.parties.listPartyMessages,
    actor && partyExternalId
      ? { partyExternalId, ...actorArgs(actor) }
      : 'skip'
  );
}