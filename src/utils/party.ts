/**
 * Pure helpers for the party system UI. No DOM, Convex or React imports so the
 * logic stays testable with `node:test` (see src/utils/party.test.ts).
 */

export interface PartyMessageLike {
  id: string;
  authorUserId: string;
  authorName: string;
  authorAvatar?: string;
  authorInitials?: string;
  text: string;
  createdAt: number;
  editedAt?: number;
  deletedAt?: number;
  canEdit?: boolean;
  canDelete?: boolean;
}

export interface GroupedPartyMessage {
  /** Key for the render list: the first message id of the group. */
  key: string;
  authorUserId: string;
  authorName: string;
  authorAvatar?: string;
  authorInitials?: string;
  createdAt: number;
  /** Consecutive messages from the same author within the group window. */
  messages: PartyMessageLike[];
}

/** Consecutive messages by the same author within 5 minutes render as one block. */
export const PARTY_MESSAGE_GROUP_MS = 5 * 60 * 1000;

export function groupPartyMessages(
  messages: PartyMessageLike[],
  groupMs = PARTY_MESSAGE_GROUP_MS
): GroupedPartyMessage[] {
  const groups: GroupedPartyMessage[] = [];
  for (const message of messages) {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.authorUserId === message.authorUserId &&
      message.createdAt - last.createdAt <= groupMs &&
      // A deleted placeholder never merges with later live messages.
      !last.messages[last.messages.length - 1].deletedAt &&
      !message.deletedAt
    ) {
      last.messages.push(message);
      last.createdAt = message.createdAt;
    } else {
      groups.push({
        key: message.id,
        authorUserId: message.authorUserId,
        authorName: message.authorName,
        authorAvatar: message.authorAvatar,
        authorInitials: message.authorInitials,
        createdAt: message.createdAt,
        messages: [message],
      });
    }
  }
  return groups;
}

export function partyInitials(name?: string | null): string {
  return (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** "12:34 PM" in local time; the party chat timestamp format. */
export function formatPartyClock(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutes} ${suffix}`;
}

/** "3 online · 5 members" style summary for party cards and the overlay. */
export function partyPresenceSummary(input: {
  onlineCount: number;
  memberCount: number;
  maxParticipants: number;
}): string {
  const online = Math.max(0, input.onlineCount);
  const members = Math.max(online, input.memberCount);
  const capacity = Math.max(members, input.maxParticipants);
  return `${online}/${capacity} online`;
}

/**
 * Turns any thrown value (Convex server errors, network failures) into one
 * readable line for toasts and inline errors.
 */
export function describePartyError(error: unknown): string {
  if (!error) return 'Something went wrong.';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    // Convex wraps ConvexError payloads as "...: message" in some runtimes.
    const message = error.message.trim();
    const colon = message.indexOf(': ');
    if (colon !== -1 && colon + 2 < message.length) {
      const tail = message.slice(colon + 2);
      // Skip the generic "Uncaught error at ..." prefix when present.
      if (!tail.startsWith('Uncaught')) return tail;
    }
    return message || 'Something went wrong.';
  }
  return 'Something went wrong.';
}

/** True when a party card should offer the Join button. */
export function canJoinPartyCard(input: {
  status: string;
  joined: boolean;
  memberCount: number;
  maxParticipants: number;
}): boolean {
  if (input.status !== 'live' || input.joined) return false;
  return input.memberCount < input.maxParticipants;
}