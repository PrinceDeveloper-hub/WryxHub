/**
 * Shared party validation and permission rules. No imports so both the Convex
 * backend and the browser UI can use the same rules (mirrors `crewRules.ts`).
 *
 * Parties are live voice/video rooms on the native WebRTC P2P mesh, so the
 * capacity bounds match the mesh limits enforced in `convex/calls.ts`.
 */

export type PartyVisibility = "public" | "private";
export type PartyRole = "owner" | "admin" | "member";
export type PartyStatus = "live" | "ended";

export const PARTY_NAME_MIN_LENGTH = 2;
export const PARTY_NAME_MAX_LENGTH = 60;
export const PARTY_DESCRIPTION_MAX_LENGTH = 500;
/** The P2P mesh clamps rooms to 2-8 participants (see convex/calls.ts). */
export const PARTY_MIN_CAPACITY = 2;
export const PARTY_MAX_CAPACITY = 8;
export const PARTY_DEFAULT_CAPACITY = 6;
export const PARTY_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const PARTY_PRESENCE_TTL_MS = 45_000;
export const PARTY_PRESENCE_HEARTBEAT_MS = 15_000;
/** A party whose room ended and whose members all went stale is cleaned up. */
export const PARTY_EMPTY_TTL_MS = 10 * 60 * 1000;
export const PARTY_MESSAGE_MAX_LENGTH = 2000;
export const PARTY_MESSAGES_PER_MINUTE = 20;

export function cleanPartyName(value?: string | null) {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

export function cleanPartyDescription(value?: string | null) {
  return (value ?? "").trim();
}

export function validatePartyName(value?: string | null): string | null {
  const name = cleanPartyName(value);
  if (!name) return "Enter a party name.";
  if (name.length < PARTY_NAME_MIN_LENGTH) {
    return `Party name must be at least ${PARTY_NAME_MIN_LENGTH} characters.`;
  }
  if (name.length > PARTY_NAME_MAX_LENGTH) {
    return `Party name must be at most ${PARTY_NAME_MAX_LENGTH} characters.`;
  }
  return null;
}

export function validatePartyDescription(value?: string | null): string | null {
  if (cleanPartyDescription(value).length > PARTY_DESCRIPTION_MAX_LENGTH) {
    return `Description must be at most ${PARTY_DESCRIPTION_MAX_LENGTH} characters.`;
  }
  return null;
}

export function validatePartyVisibility(value?: string | null): string | null {
  return value === "public" || value === "private"
    ? null
    : "Choose public or private visibility.";
}

export function validatePartyCapacity(value: number): string | null {
  if (!Number.isInteger(value)) return "Maximum members must be a whole number.";
  if (value < PARTY_MIN_CAPACITY) {
    return `Maximum members must be at least ${PARTY_MIN_CAPACITY}.`;
  }
  if (value > PARTY_MAX_CAPACITY) {
    return `Maximum members must be at most ${PARTY_MAX_CAPACITY} (P2P mesh limit).`;
  }
  return null;
}

export function validatePartyMessageText(value?: string | null): string | null {
  const text = (value ?? "").trim();
  if (!text) return "Message cannot be empty.";
  if (text.length > PARTY_MESSAGE_MAX_LENGTH) {
    return `Message must be at most ${PARTY_MESSAGE_MAX_LENGTH} characters.`;
  }
  return null;
}

export function hasPartyCapacity(activeMemberCount: number, maxMembers: number) {
  return activeMemberCount < maxMembers;
}

export function canManageParty(role: PartyRole | null | undefined) {
  return role === "owner" || role === "admin";
}

export function canInviteToParty(role: PartyRole | null | undefined) {
  return role === "owner" || role === "admin";
}

export function canRemovePartyMember(input: {
  actorRole: PartyRole;
  targetRole: PartyRole;
  actorUserId: string;
  targetUserId: string;
}) {
  if (input.actorUserId === input.targetUserId) return false;
  if (input.targetRole === "owner") return false;
  if (input.actorRole === "owner") return true;
  if (input.actorRole === "admin") return input.targetRole === "member";
  return false;
}

export function canChangePartyMemberRole(actorRole: PartyRole | null | undefined) {
  return actorRole === "owner";
}

export function canTransferPartyOwnership(actorRole: PartyRole | null | undefined) {
  return actorRole === "owner";
}

export function canEndParty(actorRole: PartyRole | null | undefined) {
  return actorRole === "owner";
}

/** Owners must transfer ownership (or end the party) instead of leaving. */
export function canLeaveParty(role: PartyRole | null | undefined) {
  return Boolean(role) && role !== "owner";
}

export function canEditPartyMessage(input: {
  actorRole: PartyRole | null | undefined;
  isAuthor: boolean;
  deleted: boolean;
}) {
  if (input.deleted) return false;
  return input.isAuthor || canManageParty(input.actorRole);
}

export function canDeletePartyMessage(input: {
  actorRole: PartyRole | null | undefined;
  isAuthor: boolean;
  deleted: boolean;
}) {
  if (input.deleted) return false;
  return input.isAuthor || canManageParty(input.actorRole);
}

export function isPartyPresenceFresh(
  lastSeenAt: number | undefined,
  now: number,
  ttl = PARTY_PRESENCE_TTL_MS,
) {
  return typeof lastSeenAt === "number" && now - lastSeenAt < ttl;
}

export function generatePartyExternalId(now = Date.now(), random = Math.random()) {
  const suffix = Math.floor(random * 36 ** 8)
    .toString(36)
    .padStart(8, "0");
  return `party-${now.toString(36)}-${suffix}`;
}