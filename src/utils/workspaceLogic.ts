import { ChatMessage, InboxMessage, ZoneItem } from '../types';
import { DEMO_OWNER_EMAIL, createZoneMembers } from './zoneLogic';

export function formatSeconds(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatCallTimer(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createZoneRecord(
  name: string,
  icon: string,
  description: string,
  idSuffix: string
): ZoneItem {
  const trimmedName = name.trim();
  const slug = trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'zone';
  return {
    id: `${slug}-${idSuffix}`,
    slug,
    name: trimmedName,
    icon,
    iconColorClass: 'text-dark-secondary',
    onlineMembers: 1,
    messageCount: 1,
    description: description.trim() || `Collaborative space for ${trimmedName}.`,
    visibility: 'public',
    createdBy: DEMO_OWNER_EMAIL,
    members: createZoneMembers([['trishit', 'Owner']]),
    shieldOn: true,
    bitrate: '128kbps',
  };
}

export function removeZoneSafely(
  zones: ZoneItem[],
  activeZoneId: string,
  zoneIdToRemove: string
): { zones: ZoneItem[]; activeZoneId: string } {
  if (zoneIdToRemove === 'general') {
    return { zones, activeZoneId };
  }
  const remaining = zones.filter((z) => z.id !== zoneIdToRemove);
  if (remaining.length === 0) {
    return { zones, activeZoneId };
  }
  const nextActive = activeZoneId === zoneIdToRemove ? remaining[0].id : activeZoneId;
  return { zones: remaining, activeZoneId: nextActive };
}

export function filterChannelMessages(
  messages: ChatMessage[],
  zoneId: string,
  channelId: string,
  searchQuery: string
): ChatMessage[] {
  const q = searchQuery.trim().toLowerCase();
  return messages.filter((m) => {
    const matchesZone = m.zoneId === zoneId;
    const matchesChannel = m.channelId === channelId;
    const matchesQuery =
      !q ||
      m.text.toLowerCase().includes(q) ||
      m.authorName.toLowerCase().includes(q) ||
      (m.meetingCard?.title.toLowerCase().includes(q) ?? false);
    return matchesZone && matchesChannel && matchesQuery;
  });
}

export function toggleMessageReaction(
  messages: ChatMessage[],
  messageId: string,
  reactionId: string
): ChatMessage[] {
  return messages.map((m) => {
    if (m.id !== messageId) return m;
    return {
      ...m,
      reactions: m.reactions.map((rx) =>
        rx.id === reactionId
          ? {
              ...rx,
              reacted: !rx.reacted,
              count: rx.reacted ? Math.max(0, rx.count - 1) : rx.count + 1,
            }
          : rx
      ),
    };
  });
}

export function countUnreadInbox(items: InboxMessage[]): number {
  return items.reduce(
    (acc, item) => acc + (item.unread && !item.muted ? 1 : 0),
    0
  );
}
