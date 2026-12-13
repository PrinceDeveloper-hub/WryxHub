import { useSyncExternalStore } from "react";

export interface ChatSummary {
  id: string;
  name: string;
  isGroup: boolean;
  avatar?: string;
  online?: string;
  isPinned: boolean;
  isArchived: boolean;
  isMuted: boolean;
  unread: number;
  encryption: boolean;
  disappearing: boolean;
  lastMessage: {
    text: string;
    time: number;
    fromMe: boolean;
    status: "sent" | "delivered" | "read";
  };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const initialChats: ChatSummary[] = [
  {
    id: "1",
    name: "Sarah Johnson",
    isGroup: false,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah",
    online: "online",
    isPinned: true,
    isArchived: false,
    isMuted: false,
    unread: 2,
    encryption: true,
    disappearing: false,
    lastMessage: {
      text: "Thanks! Got it.",
      time: Date.now() - 2 * MINUTE,
      fromMe: true,
      status: "delivered",
    },
  },
  {
    id: "2",
    name: "Mike Chen",
    isGroup: false,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Mike",
    online: "last seen 12 minutes ago",
    isPinned: false,
    isArchived: false,
    isMuted: false,
    unread: 0,
    encryption: true,
    disappearing: false,
    lastMessage: {
      text: "I'll send the build over tonight.",
      time: Date.now() - 35 * MINUTE,
      fromMe: false,
      status: "read",
    },
  },
  {
    id: "3",
    name: "Project Alpha",
    isGroup: true,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Project",
    online: "5 participants",
    isPinned: false,
    isArchived: false,
    isMuted: true,
    unread: 7,
    encryption: true,
    disappearing: true,
    lastMessage: {
      text: "Alex: Sprint review moved to Friday",
      time: Date.now() - 3 * HOUR,
      fromMe: false,
      status: "read",
    },
  },
  {
    id: "4",
    name: "Emma Wilson",
    isGroup: false,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Emma",
    online: "online",
    isPinned: false,
    isArchived: false,
    isMuted: false,
    unread: 1,
    encryption: true,
    disappearing: false,
    lastMessage: {
      text: "That works for me, thanks!",
      time: Date.now() - 5 * HOUR,
      fromMe: false,
      status: "read",
    },
  },
  {
    id: "5",
    name: "Design Team",
    isGroup: true,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Design",
    online: "12 participants",
    isPinned: false,
    isArchived: false,
    isMuted: false,
    unread: 0,
    encryption: true,
    disappearing: false,
    lastMessage: {
      text: "You: Uploaded the new mockups",
      time: Date.now() - DAY,
      fromMe: true,
      status: "read",
    },
  },
  {
    id: "6",
    name: "David Kim",
    isGroup: false,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=David",
    online: "last seen yesterday",
    isPinned: false,
    isArchived: true,
    isMuted: false,
    unread: 0,
    encryption: true,
    disappearing: false,
    lastMessage: {
      text: "Let's catch up next week.",
      time: Date.now() - 2 * DAY,
      fromMe: false,
      status: "read",
    },
  },
  {
    id: "7",
    name: "Family",
    isGroup: true,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Family",
    online: "4 participants",
    isPinned: false,
    isArchived: false,
    isMuted: true,
    unread: 3,
    encryption: true,
    disappearing: false,
    lastMessage: {
      text: "Mom: Dinner on Sunday?",
      time: Date.now() - 3 * DAY,
      fromMe: false,
      status: "read",
    },
  },
];

let chats: ChatSummary[] = initialChats;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return chats;
}

export function useChats() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function patchChat(id: string, patch: Partial<ChatSummary>) {
  chats = chats.map((chat) => (chat.id === id ? { ...chat, ...patch } : chat));
  emit();
}

export function markChatRead(id: string) {
  patchChat(id, { unread: 0 });
}

export function deleteChat(id: string) {
  chats = chats.filter((chat) => chat.id !== id);
  emit();
}

export function getChat(id: string) {
  return chats.find((chat) => chat.id === id);
}
