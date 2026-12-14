import React, { useMemo, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type {
  ChatMessage,
  DiscoverCrew,
  InboxMessage,
  MeetingCardData,
  ZoneItem,
  ZoneVisibility,
} from '../types';
import {
  BackendContext,
  clockLabel,
  type BackendActions,
  type BackendBridge,
} from './backend';
import { DEMO_OWNER_EMAIL, createZoneMembers, slugifyZoneName } from '../utils/zoneLogic';

function fire(promise: Promise<unknown> | void) {
  if (!promise) return;
  promise.catch((error) => {
    // The demo must keep working even if the deployment is unreachable.
    console.warn('[wryxhub backend]', error);
  });
}

/**
 * Safety net for a broken deployment (schema drift, failed deploy, offline).
 * `useQuery` throws during render, so the boundary sits *outside* the provider
 * and falls back to the local-only demo by simply skipping the bridge.
 */
class BackendErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('[wryxhub backend] disabled after error', error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Mount this inside a Convex provider. Degrades to local demo data on error. */
export const ConvexBackendProviders: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <BackendErrorBoundary fallback={<>{children}</>}>
    <ConvexBackendProvider>{children}</ConvexBackendProvider>
  </BackendErrorBoundary>
);

/** InboxMessage -> the args accepted by `inbox.seed`. */
function toSeedThread(item: InboxMessage) {
  const openerAuthor = item.detailAuthor ?? item.senderName;
  const openerIsContact = openerAuthor === item.senderName;

  return {
    externalId: item.id,
    kind: item.isGroup ? ('clan' as const) : ('dm' as const),
    title: item.senderName,
    avatar: item.senderAvatar,
    initials: item.senderInitials,
    ringClass: item.senderRingClass,
    isBot: item.isBot,
    botIcon: item.botIcon,
    tag: item.tag,
    tagStyleClass: item.tagStyleClass,
    category: item.category,
    channelLabel: item.channelLabel,
    summary: item.summary,
    unreadCount: item.unread ? 1 : 0,
    muted: false,
    members: item.members,
    messages: [
      {
        authorName: openerAuthor,
        authorAvatar: openerIsContact ? item.senderAvatar : undefined,
        authorInitials: openerIsContact ? item.senderInitials : undefined,
        text: item.detailText,
        timestamp: item.timestamp,
      },
      ...item.replies.map((reply) => ({
        authorName: reply.author,
        text: reply.text,
        timestamp: reply.timestamp,
      })),
    ],
  };
}

export const ConvexBackendProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activeCallKey, setActiveCallKey] = useState<string | null>(null);

  const threadRows = useQuery(api.inbox.listThreads);
  const messageRows = useQuery(api.chat.listMessages, { limit: 300 });
  const zoneRows = useQuery(api.chat.listZones);
  const crewRows = useQuery(api.chat.listCrews);
  const callRow = useQuery(
    api.calls.getByClientKey,
    activeCallKey ? { clientKey: activeCallKey } : 'skip'
  );

  const seedInboxMutation = useMutation(api.inbox.seed);
  const sendInboxMutation = useMutation(api.inbox.sendMessage);
  const markReadMutation = useMutation(api.inbox.markRead);
  const muteMutation = useMutation(api.inbox.setMuted);

  const seedChatMutation = useMutation(api.chat.seed);
  const sendChatMutation = useMutation(api.chat.sendMessage);
  const toggleReactionMutation = useMutation(api.chat.toggleReaction);
  const createZoneMutation = useMutation(api.chat.createZone);
  const deleteZoneMutation = useMutation(api.chat.deleteZone);
  const toggleCrewMutation = useMutation(api.chat.toggleCrewJoin);

  const startCallMutation = useMutation(api.calls.start);
  const endCallMutation = useMutation(api.calls.end);
  const setCallMediaMutation = useMutation(api.calls.setMedia);
  const sendCallMessageMutation = useMutation(api.calls.sendMessage);

  const inboxThreads = useMemo<InboxMessage[] | undefined>(() => {
    if (!threadRows) return undefined;
    return threadRows.map((thread) => {
      const [opener, ...rest] = thread.messages;
      const openerAuthor = opener?.authorName ?? thread.title;
      return {
        id: thread.externalId,
        senderName: thread.title,
        senderAvatar: thread.avatar,
        senderInitials: thread.initials,
        senderRingClass: thread.ringClass,
        isBot: thread.isBot,
        isGroup: thread.kind === 'clan',
        botIcon: thread.botIcon,
        tag: thread.tag,
        tagStyleClass: thread.tagStyleClass,
        summary: thread.summary,
        detailText: opener?.text ?? '',
        detailAuthor: openerAuthor,
        channelLabel: thread.channelLabel,
        timestamp: opener?.timestamp ?? '',
        unread: thread.unreadCount > 0,
        muted: thread.muted,
        category: thread.category,
        replies: rest.map((message) => ({
          id: message._id,
          author: message.authorName,
          authorAvatar: message.authorAvatar,
          authorInitials: message.authorInitials,
          text: message.text,
          timestamp: message.timestamp,
        })),
        members: thread.members,
      } satisfies InboxMessage;
    });
  }, [threadRows]);

  const chatMessages = useMemo<ChatMessage[] | undefined>(() => {
    if (!messageRows) return undefined;
    return messageRows.map((message) => ({
      id: message.externalId,
      zoneId: message.zoneId,
      channelId: message.channelId,
      authorName: message.authorName,
      authorAvatar: message.authorAvatar,
      authorInitials: message.authorInitials,
      authorRingClass: message.authorRingClass,
      isApp: message.isApp,
      appIcon: message.appIcon,
      text: message.text,
      inlineIcon: message.inlineIcon,
      inlineIconColorClass: message.inlineIconColorClass,
      inlineSuffix: message.inlineSuffix,
      timestamp: message.timestamp,
      reactions: message.reactions,
      meetingCard: message.meetingCard as MeetingCardData | undefined,
      attachmentImage: message.attachmentImage,
    }));
  }, [messageRows]);

  const zones = useMemo<ZoneItem[] | undefined>(() => {
    if (!zoneRows) return undefined;
    return zoneRows.map((zone): ZoneItem => ({
      id: zone.externalId,
      // The deployment stores the display fields only, so rebuild the
      // access fields the UI needs from the seeded demo workspace.
      slug: slugifyZoneName(zone.name) || zone.externalId,
      name: zone.name,
      icon: zone.icon,
      iconColorClass: zone.iconColorClass,
      onlineMembers: zone.onlineMembers,
      messageCount: zone.messageCount,
      description: zone.description,
      visibility: 'public' as ZoneVisibility,
      createdBy: DEMO_OWNER_EMAIL,
      members: createZoneMembers([['trishit', 'Owner']]),
      shieldOn: zone.shieldOn,
      bitrate: zone.bitrate,
      bannerImage: zone.bannerImage,
    }));
  }, [zoneRows]);

  const crews = useMemo<DiscoverCrew[] | undefined>(() => {
    if (!crewRows) return undefined;
    return crewRows.map((crew) => ({
      id: crew.externalId,
      name: crew.name,
      category: crew.category,
      members: crew.members,
      online: crew.online,
      image: crew.image,
      joined: crew.joined,
      description: crew.description,
      featured: crew.featured,
    }));
  }, [crewRows]);

  const activeCallMessages = useMemo(() => {
    if (!callRow) return undefined;
    return callRow.messages.map((message) => ({
      id: message._id,
      authorName: message.authorName,
      authorAvatar: message.authorAvatar,
      text: message.text,
      timestamp: clockLabel(message.createdAt),
    }));
  }, [callRow]);

  const actions: BackendActions = {
    seedInbox: (threads) =>
      fire(seedInboxMutation({ threads: threads.map(toSeedThread) })),
    sendInboxMessage: (threadId, authorName, text, authorAvatar) =>
      fire(
        sendInboxMutation({
          threadExternalId: threadId,
          authorName,
          authorAvatar,
          text,
          timestamp: clockLabel(Date.now()),
        })
      ),
    markInboxRead: (threadId) =>
      fire(markReadMutation({ threadExternalId: threadId })),
    setInboxMuted: (threadId, muted) =>
      fire(muteMutation({ threadExternalId: threadId, muted })),

    seedChat: (seedZones, seedMessages, seedCrews) =>
      fire(
        seedChatMutation({
          zones: seedZones.map((zone) => ({
            externalId: zone.id,
            name: zone.name,
            icon: zone.icon,
            iconColorClass: zone.iconColorClass,
            onlineMembers: zone.onlineMembers,
            messageCount: zone.messageCount,
            description: zone.description,
            shieldOn: zone.shieldOn,
            bitrate: zone.bitrate,
            bannerImage: zone.bannerImage,
          })),
          messages: seedMessages.map((message) => ({
            externalId: message.id,
            zoneId: message.zoneId,
            channelId: message.channelId,
            authorName: message.authorName,
            authorAvatar: message.authorAvatar,
            authorInitials: message.authorInitials,
            authorRingClass: message.authorRingClass,
            isApp: message.isApp,
            appIcon: message.appIcon,
            text: message.text,
            inlineIcon: message.inlineIcon,
            inlineIconColorClass: message.inlineIconColorClass,
            inlineSuffix: message.inlineSuffix,
            timestamp: message.timestamp,
            reactions: message.reactions,
            meetingCard: message.meetingCard,
            attachmentImage: message.attachmentImage,
          })),
          crews: seedCrews.map((crew) => ({
            externalId: crew.id,
            name: crew.name,
            category: crew.category,
            members: crew.members,
            online: crew.online,
            image: crew.image,
            joined: crew.joined,
            description: crew.description,
            featured: crew.featured,
          })),
        })
      ),
    sendChatMessage: (message) =>
      fire(
        sendChatMutation({
          zoneId: message.zoneId,
          channelId: message.channelId,
          authorName: message.authorName,
          authorAvatar: message.authorAvatar,
          authorInitials: message.authorInitials,
          text: message.text,
          externalId: message.id,
          attachmentImage: message.attachmentImage,
          timestamp: message.timestamp,
        })
      ),
    toggleCrewJoin: (crewId) => fire(toggleCrewMutation({ crewExternalId: crewId })),

    toggleReaction: (messageId, reactionId) =>
      fire(
        toggleReactionMutation({
          messageExternalId: messageId,
          reactionId,
        })
      ),
    createZone: (zone) =>
      fire(
        createZoneMutation({
          externalId: zone.id,
          name: zone.name,
          icon: zone.icon,
          iconColorClass: zone.iconColorClass,
          onlineMembers: zone.onlineMembers,
          messageCount: zone.messageCount,
          description: zone.description,
          shieldOn: zone.shieldOn,
          bitrate: zone.bitrate,
          bannerImage: zone.bannerImage,
        })
      ),
    deleteZone: (zoneId) => fire(deleteZoneMutation({ externalId: zoneId })),

    startCall: (input, startedBy) =>
      fire(
        startCallMutation({
          clientKey: input.clientKey,
          kind: input.kind,
          scope: input.scope,
          title: input.title,
          threadExternalId: input.threadId,
          startedBy,
          participants: input.participants,
          timestamp: clockLabel(Date.now()),
        })
      ),
    endCall: (clientKey) =>
      fire(endCallMutation({ clientKey, timestamp: clockLabel(Date.now()) })),
    setActiveCall: (clientKey) => setActiveCallKey(clientKey),
    setCallMedia: (clientKey, name, patch) =>
      fire(
        setCallMediaMutation({
          clientKey,
          name,
          ...patch,
        })
      ),
    sendCallMessage: (clientKey, authorName, text) =>
      fire(sendCallMessageMutation({ clientKey, authorName, text })),
  };

  const value: BackendBridge = {
    enabled: true,
    inboxThreads,
    chatMessages,
    zones,
    crews,
    activeCallMessages,
    actions,
  };

  return (
    <BackendContext.Provider value={value}>{children}</BackendContext.Provider>
  );
};
