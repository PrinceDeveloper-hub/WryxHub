/**
 * Shared crew validation and permission rules. No imports so both the Convex
 * backend and the browser UI can use the same rules.
 */

export type CrewVisibility = "public" | "private";
export type CrewRole = "owner" | "admin" | "member";

export const CREW_NAME_MIN_LENGTH = 2;
export const CREW_NAME_MAX_LENGTH = 60;
export const CREW_DESCRIPTION_MAX_LENGTH = 500;
export const CREW_MIN_CAPACITY = 2;
export const CREW_MAX_CAPACITY = 100000;
export const CREW_DEFAULT_CAPACITY = 50;
export const CREW_CHANNEL_NAME_MAX_LENGTH = 40;
export const CREW_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const CREW_PRESENCE_TTL_MS = 45_000;
export const CREW_PRESENCE_HEARTBEAT_MS = 15_000;
export const DEFAULT_CREW_EXTERNAL_ID = "default-crew";
export const DEFAULT_CREW_NAME = "Apex Cyber Squad";

export function cleanCrewName(value?: string | null) {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

export function cleanCrewDescription(value?: string | null) {
  return (value ?? "").trim();
}

export function validateCrewName(value?: string | null): string | null {
  const name = cleanCrewName(value);
  if (!name) return "Enter a crew name.";
  if (name.length < CREW_NAME_MIN_LENGTH) {
    return `Crew name must be at least ${CREW_NAME_MIN_LENGTH} characters.`;
  }
  if (name.length > CREW_NAME_MAX_LENGTH) {
    return `Crew name must be at most ${CREW_NAME_MAX_LENGTH} characters.`;
  }
  return null;
}

export function validateCrewDescription(value?: string | null): string | null {
  if (cleanCrewDescription(value).length > CREW_DESCRIPTION_MAX_LENGTH) {
    return `Description must be at most ${CREW_DESCRIPTION_MAX_LENGTH} characters.`;
  }
  return null;
}

export function validateCrewVisibility(value?: string | null): string | null {
  return value === "public" || value === "private"
    ? null
    : "Choose public or private visibility.";
}

export function validateCrewCapacity(value: number): string | null {
  if (!Number.isInteger(value)) return "Maximum members must be a whole number.";
  if (value < CREW_MIN_CAPACITY) {
    return `Maximum members must be at least ${CREW_MIN_CAPACITY}.`;
  }
  if (value > CREW_MAX_CAPACITY) {
    return `Maximum members must be at most ${CREW_MAX_CAPACITY}.`;
  }
  return null;
}

export function validateCrewChannelName(value?: string | null): string | null {
  const name = cleanCrewName(value);
  if (!name) return "Enter a channel name.";
  if (name.length > CREW_CHANNEL_NAME_MAX_LENGTH) {
    return `Channel name must be at most ${CREW_CHANNEL_NAME_MAX_LENGTH} characters.`;
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9 _-]*$/.test(name)) {
    return "Use letters, numbers, spaces, underscores or hyphens only.";
  }
  return null;
}

export function normalizeCrewChannelName(value?: string | null) {
  return cleanCrewName(value).replace(/\s+/g, "-").toLowerCase();
}

export function hasCrewCapacity(activeMemberCount: number, maxMembers: number) {
  return activeMemberCount < maxMembers;
}

export function canManageCrew(role: CrewRole | null | undefined) {
  return role === "owner" || role === "admin";
}

export function canInviteToCrew(
  role: CrewRole | null | undefined,
  allowMemberInvites: boolean,
) {
  return role === "owner" || role === "admin" || (role === "member" && allowMemberInvites);
}

export function canRemoveCrewMember(input: {
  actorRole: CrewRole;
  targetRole: CrewRole;
  actorId: string;
  targetId: string;
  isDefault: boolean;
}) {
  if (input.isDefault) return false;
  if (input.actorId === input.targetId) return false;
  if (input.targetRole === "owner") return false;
  if (input.actorRole === "owner") return true;
  if (input.actorRole === "admin") return input.targetRole === "member";
  return false;
}

export function canChangeCrewMemberRole(actorRole: CrewRole | null | undefined) {
  return actorRole === "owner";
}

export function canTransferCrewOwnership(
  actorRole: CrewRole | null | undefined,
  isDefault: boolean,
) {
  return actorRole === "owner" && !isDefault;
}

export function canDeleteCrew(
  actorRole: CrewRole | null | undefined,
  isDefault: boolean,
) {
  return actorRole === "owner" && !isDefault;
}

export function canLeaveCrew(input: {
  role: CrewRole | null | undefined;
  isDefault: boolean;
  isOwner: boolean;
}) {
  if (!input.role || input.isDefault) return false;
  return !input.isOwner && input.role !== "owner";
}

export function isCrewPresenceFresh(
  lastHeartbeatAt: number | undefined,
  now: number,
  ttl = CREW_PRESENCE_TTL_MS,
) {
  return typeof lastHeartbeatAt === "number" && now - lastHeartbeatAt < ttl;
}

export function generateCrewExternalId(now = Date.now(), random = Math.random()) {
  const suffix = Math.floor(random * 36 ** 8)
    .toString(36)
    .padStart(8, "0");
  return `crew-${now.toString(36)}-${suffix}`;
}
