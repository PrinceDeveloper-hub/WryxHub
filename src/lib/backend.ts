import { createContext, useContext } from 'react';
import type { ChatMessage, DiscoverCrew, InboxMessage, ZoneItem } from '../types';

/**
 * Bridge between the demo UI and the Convex deployment.
 *
 * The whole workspace is local-first: every screen keeps working with the
 * bundled demo data. When `VITE_CONVEX_URL` is configured, ConvexBackendProvider
 * fills this context so messages, inbox threads and calls are also persisted in
 * Convex and streamed back live.
 */

export interface CallChatLine {
  id: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  timestamp: string;
}

export interface CallStartInput {
  clientKey: string;
  kind: 'voice' | 'video';
  scope: 'direct' | 'clan' | 'party';
  title: string;
  threadId?: string;
  participants: { name: string; avatar?: string; initials?: string }[];
}

export interface BackendActions {
  /** Push the demo inbox into an empty deployment. */
  seedInbox: (threads: InboxMessage[]) => void;
  sendInboxMessage: (
    threadId: string,
    authorName: string,
    text: string,
    authorAvatar?: string
  ) => void;
  markInboxRead: (threadId: string) => void;
  setInboxMuted: (threadId: string, muted: boolean) => void;

  /** Push the demo zones/messages/crews into an empty deployment. */
  seedChat: (
    zones: ZoneItem[],
    messages: ChatMessage[],
    crews: DiscoverCrew[]
  ) => void;
  sendChatMessage: (message: ChatMessage) => void;
  toggleReaction: (messageId: string, reactionId: string) => void;
  createZone: (zone: ZoneItem) => void;
  deleteZone: (zoneId: string) => void;
  toggleCrewJoin: (crewId: string) => void;

  startCall: (input: CallStartInput, startedBy: string) => void;
  endCall: (clientKey: string) => void;
  setActiveCall: (clientKey: string | null) => void;
  setCallMedia: (
    clientKey: string,
    name: string,
    patch: { isMuted?: boolean; isCameraOn?: boolean; isScreenSharing?: boolean }
  ) => void;
  sendCallMessage: (clientKey: string, authorName: string, text: string) => void;
}

export interface BackendBridge {
  /** True when a Convex client is reachable and the bridge is live. */
  enabled: boolean;
  /** Live inbox threads, mapped to the UI shape. */
  inboxThreads?: InboxMessage[];
  /** Live zone/channel messages, mapped to the UI shape. */
  chatMessages?: ChatMessage[];
  zones?: ZoneItem[];
  crews?: DiscoverCrew[];
  /** Chat lines for the call currently open in the call screen. */
  activeCallMessages?: CallChatLine[];
  actions: BackendActions;
}

const noop = () => {};

export const NOOP_BACKEND_ACTIONS: BackendActions = {
  seedInbox: noop,
  sendInboxMessage: noop,
  markInboxRead: noop,
  setInboxMuted: noop,
  seedChat: noop,
  sendChatMessage: noop,
  toggleReaction: noop,
  createZone: noop,
  deleteZone: noop,
  toggleCrewJoin: noop,
  startCall: noop,
  endCall: noop,
  setActiveCall: noop,
  setCallMedia: noop,
  sendCallMessage: noop,
};

export const BackendContext = createContext<BackendBridge>({
  enabled: false,
  actions: NOOP_BACKEND_ACTIONS,
});

export const useBackend = () => useContext(BackendContext);

/** Current clock label for optimistic/local call chat lines. */
export function clockLabel(ts: number) {
  return new Date(ts).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}
