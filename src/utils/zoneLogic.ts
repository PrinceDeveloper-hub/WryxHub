import { ChatMessage, ZoneItem, ZoneMember, ZoneVisibility } from '../types';

/** Every demo zone belongs to this workspace. */
export const WORKSPACE_ID = 'wryxhub';

/** The seeded demo owner. Signed-in demo users are matched by email. */
export const DEMO_OWNER_EMAIL = 'user@user.com';

const AVATARS = {
  trishit: '/src/assets/images/avatar_trishit_1797180577913.jpg',
  riya: '/src/assets/images/avatar_riya_1797180576364.jpg',
  aarav: '/src/assets/images/avatar_aarav_1797180578482.jpg',
  meera: '/src/assets/images/avatar_meera_1797180616437.jpg',
};

type PersonKey = keyof typeof AVATARS;

const PEOPLE: Record<PersonKey, { id: string; name: string; email: string; avatar: string; initials: string }> = {
  trishit: {
    id: 'user_1',
    name: 'Trishit Karmakar',
    email: DEMO_OWNER_EMAIL,
    avatar: AVATARS.trishit,
    initials: 'TK',
  },
  riya: {
    id: 'user_2',
    name: 'Riya Sharma',
    email: 'riya@wryxhub.dev',
    avatar: AVATARS.riya,
    initials: 'RS',
  },
  aarav: {
    id: 'user_3',
    name: 'Aarav',
    email: 'aarav@wryxhub.dev',
    avatar: AVATARS.aarav,
    initials: 'AA',
  },
  meera: {
    id: 'user_4',
    name: 'Meera Nair',
    email: 'meera@wryxhub.dev',
    avatar: AVATARS.meera,
    initials: 'MN',
  },
};

/** Build a zone member list from people keys and their zone roles. */
export function createZoneMembers(rows: Array<[PersonKey, ZoneMember['role']]>): ZoneMember[] {
  return rows.map(([key, role], index) => ({
    ...PEOPLE[key],
    role,
    online: index < 2,
  }));
}

/** Turns any zone name into a URL-safe slug. */
export function slugifyZoneName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/** Returns a slug that is not used by another zone yet. */
export function uniqueZoneSlug(name: string, zones: ZoneItem[]): string {
  const base = slugifyZoneName(name) || 'zone';
  let candidate = base;
  let suffix = 2;
  const taken = new Set(zones.map((zone) => zone.slug.toLowerCase()));
  while (taken.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export function findZoneBySlug(zones: ZoneItem[], slug: string): ZoneItem | null {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    // Keep the raw slug when it is not valid URI encoding.
  }
  const wanted = decoded.trim().toLowerCase();
  if (!wanted) return null;
  return zones.find((zone) => zone.slug.toLowerCase() === wanted) ?? null;
}

export function isZoneMember(zone: ZoneItem, email: string | null | undefined): boolean {
  if (!email) return false;
  const wanted = email.trim().toLowerCase();
  return zone.members.some((member) => member.email.toLowerCase() === wanted);
}

/** Private zones are visible to members and their creator only. */
export function canAccessZone(zone: ZoneItem, email: string | null | undefined): boolean {
  if (zone.visibility === 'public') return true;
  if (!email) return false;
  return isZoneMember(zone, email) || zone.createdBy.toLowerCase() === email.trim().toLowerCase();
}

/** Owners and admins of a zone may change it. */
export function canManageZone(zone: ZoneItem, email: string | null | undefined): boolean {
  if (!email) return false;
  if (zone.createdBy.toLowerCase() === email.trim().toLowerCase()) return true;
  const member = zone.members.find(
    (candidate) => candidate.email.toLowerCase() === email.trim().toLowerCase()
  );
  return member?.role === 'Owner' || member?.role === 'Admin';
}

export function zoneMemberRole(
  zone: ZoneItem,
  email: string | null | undefined
): ZoneMember['role'] | null {
  if (!email) return null;
  const wanted = email.trim().toLowerCase();
  return zone.members.find((member) => member.email.toLowerCase() === wanted)?.role ?? null;
}

/** Zones a signed-in user can see in the sidebar. */
export function visibleZones(zones: ZoneItem[], email: string | null | undefined): ZoneItem[] {
  return zones.filter((zone) => !zone.archivedAt && canAccessZone(zone, email));
}

/** A zone name must be present, short enough, and unique in the workspace. */
export function validateZoneName(
  name: string,
  zones: ZoneItem[],
  ignoreZoneId?: string
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a zone name.';
  if (trimmed.length < 2) return 'Use at least 2 characters.';
  if (trimmed.length > 40) return 'Use 40 characters or fewer.';
  const clash = zones.some(
    (zone) =>
      zone.id !== ignoreZoneId && zone.name.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (clash) return `A zone named "${trimmed}" already exists.`;
  return null;
}

export interface NewZoneInput {
  name: string;
  icon: string;
  description: string;
  visibility: ZoneVisibility;
  createdBy: string;
  createdByName?: string;
  members: ZoneMember[];
}

const FALLBACK_COLOR = 'text-dark-secondary';

/** Builds a complete zone record, including slug and the creator membership. */
export function createZone(input: NewZoneInput, zones: ZoneItem[], idSuffix: string): ZoneItem {
  const name = input.name.trim();
  const slug = uniqueZoneSlug(name, zones);
  const description = input.description.trim() || `Collaborative space for ${name}.`;
  const creatorEmail = input.createdBy.toLowerCase();
  const hasCreator = input.members.some((member) => member.email.toLowerCase() === creatorEmail);
  const members = hasCreator
    ? input.members
    : [
        {
          id: `zm-${Date.now()}`,
          name: input.createdByName?.trim() || 'You',
          email: creatorEmail,
          role: 'Owner' as const,
          initials: (input.createdByName?.trim() || 'You')
            .split(' ')
            .map((word) => word[0])
            .join('')
            .slice(0, 2)
            .toUpperCase(),
          online: true,
        },
        ...input.members,
      ];

  return {
    id: `${slug}-${idSuffix}`,
    slug,
    name,
    icon: input.icon,
    iconColorClass: FALLBACK_COLOR,
    onlineMembers: 1,
    messageCount: 1,
    description,
    visibility: input.visibility,
    createdBy: creatorEmail,
    members,
    shieldOn: true,
    bitrate: '128kbps',
  };
}

/**
 * Repairs zone records loaded from older builds: adds slugs, visibility,
 * creator and member data without changing the existing zone ids.
 */
export function normalizeZone(zone: ZoneItem, zones: ZoneItem[]): ZoneItem {
  const name = zone.name?.trim() || 'Zone';
  const slug =
    typeof zone.slug === 'string' && zone.slug.trim()
      ? zone.slug.trim().toLowerCase()
      : uniqueZoneSlug(name, zones);
  const createdBy = zone.createdBy || DEMO_OWNER_EMAIL;
  const members =
    Array.isArray(zone.members) && zone.members.length > 0
      ? zone.members
      : createZoneMembers([
          ['trishit', 'Owner'],
          ['riya', 'Member'],
        ]);

  return {
    ...zone,
    name,
    slug,
    icon: zone.icon || 'tag',
    iconColorClass: zone.iconColorClass || FALLBACK_COLOR,
    description: zone.description || `Collaborative space for ${name}.`,
    visibility: zone.visibility === 'private' ? 'private' : 'public',
    createdBy,
    members,
  };
}

/** Keeps the persisted message list free of messages from removed zones. */
export function removeZoneMessages(
  messages: ChatMessage[],
  zoneIdToRemove: string
): ChatMessage[] {
  return messages.filter((message) => message.zoneId !== zoneIdToRemove);
}

/** Adds a system-style message to a zone after a member change. */
export function zoneActivityMessage(
  zone: ZoneItem,
  authorName: string,
  authorAvatar: string | undefined,
  text: string,
  timestamp: string
): ChatMessage {
  return {
    id: `m-zone-${Date.now()}`,
    zoneId: zone.id,
    channelId: 'general',
    authorName,
    authorAvatar,
    timestamp,
    text,
    reactions: [],
  };
}
