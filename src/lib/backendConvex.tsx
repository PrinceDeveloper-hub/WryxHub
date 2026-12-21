import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type {
  ActiveCallInfo,
  CallParticipant,
  ChatMessage,
  CrewActionResult,
  CrewChannelMessage,
  CrewDetails,
  CrewInvitationView,
  DiscoverCrew,
  FriendActionResult,
  FriendProfile,
  FriendRequestView,
  InboxMessage,
  IncomingCall,
  MeetingCardData,
  VoiceChannelPresence,
  UserAvatarProfile,
  ViewerProfile,
  WatchPartyState,
  WebRTCRoomConfig,
  ZoneItem,
  ZoneVisibility,
} from '../types';
import { useAuth } from './auth';
import { convexClient } from './convexClient';
import {
  BackendContext,
  clockLabel,
  type BackendActions,
  type BackendBridge,
  type MusicLikedTrack,
  type MusicUserPlaylist,
} from './backend';
import type { JamendoTrackSnapshot } from '../../shared/jamendo';
import { slugifyZoneName } from '../utils/zoneLogic';
import { DEFAULT_ICE_SERVERS } from './webrtc/iceServers';

function fire(promise: Promise<unknown> | void) {
  if (!promise) return;
  promise.catch((error) => {
    // The demo must keep working even if the deployment is unreachable.
    console.warn('[wryxhub backend]', error);
  });
}

/**
 * Race a promise against a timeout. If the timeout wins, rejects with a
 * timeout error. This prevents mutations from hanging indefinitely when
 * the Convex backend is unreachable (common on Vercel with bad VITE_CONVEX_URL).
 */
async function withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
  const timeoutPromise = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error(`Convex request timed out after ${ms}ms`)), ms)
  );
  return Promise.race([promise, timeoutPromise]);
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

export const ConvexBackendProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activeCallKey, setActiveCallKey] = useState<string | null>(null);
  const [activeCrewId, setActiveCrewId] = useState<string | null>(null);
  const [activeCrewChannel, setActiveCrewChannel] = useState<{
    crewId: string;
    channelId: string;
  } | null>(null);
  const { user } = useAuth();
  const callerName = user?.name ?? '';
  const callerEmail = user?.email ?? '';
  const callerIdentity = { name: callerName, email: callerEmail };
  /**
   * Owner of the demo workspace rows in Convex. Every account gets its own
   * zones/chat/inbox/crews, so a new account starts empty instead of loading
   * rows left behind by whoever used this deployment before.
   */
  const ownerKey = user?.id ?? '';

  const friendIdentity = {
    email: callerEmail || undefined,
    name: callerName || undefined,
    ownerKey: ownerKey || undefined,
  };
  const viewerProfileRow = useQuery(
    api.users.getViewerProfile,
    callerEmail || callerName || ownerKey ? friendIdentity : 'skip',
  );
  const friendRows = useQuery(api.friends.getFriendsList, friendIdentity);
  const friendRequestRows = useQuery(api.friends.getPendingRequests, friendIdentity);
  const friendSuggestionRows = useQuery(api.friends.getSuggestedUsers, {
    ...friendIdentity,
    searchQuery: undefined,
  });
  const threadRows = useQuery(api.inbox.listThreads, { ownerKey });
  const messageRows = useQuery(api.chat.listMessages, { ownerKey, limit: 300 });
  const zoneRows = useQuery(api.chat.listZones, { ownerKey });
  const crewRows = useQuery(api.chat.listCrews, { ...friendIdentity });
  const crewDetailsRow = useQuery(
    api.chat.getCrewDetails,
    activeCrewId ? { crewExternalId: activeCrewId, ...friendIdentity } : 'skip',
  );
  const crewInvitationRows = useQuery(api.chat.listCrewInvitations, { ...friendIdentity });
  const crewChannelMessageRows = useQuery(
    api.chat.listCrewChannelMessages,
    activeCrewChannel
      ? {
          crewExternalId: activeCrewChannel.crewId,
          channelId: activeCrewChannel.channelId,
          ...friendIdentity,
        }
      : 'skip',
  );
  const callRow = useQuery(
    api.calls.getByClientKey,
    activeCallKey
      ? { clientKey: activeCallKey, name: callerName, email: callerEmail }
      : 'skip',
  );
  const incomingRows = useQuery(
    api.calls.incomingFor,
    callerName || callerEmail ? callerIdentity : 'skip',
  );
  const voiceRows = useQuery(
    api.voiceChannels.list,
    callerName || callerEmail ? callerIdentity : 'skip',
  );
  const partyRow = useQuery(
    api.watchParty.get,
    activeCallKey
      ? { clientKey: activeCallKey, name: callerName, email: callerEmail }
      : 'skip',
  );
  const musicLibraryRow = useQuery(
    api.music.getLibrary,
    ownerKey ? { ownerKey } : 'skip',
  );

  const ensureUserMutation = useMutation(api.users.ensureUser);
  const updatePresenceMutation = useMutation(api.users.updatePresence);
  const updateAvatarMutation = useMutation(api.users.updateAvatar);
  const claimUsernameMutation = useMutation(api.users.claimUsername);
  const sendFriendRequestMutation = useMutation(api.friends.sendFriendRequest);
  const respondFriendRequestMutation = useMutation(api.friends.respondToFriendRequest);
  const removeFriendMutation = useMutation(api.friends.removeFriend);

  const sendInboxMutation = useMutation(api.inbox.sendMessage);
  const repairDmThreadsMutation = useMutation(api.inbox.repairLegacyDmThreads);
  const uploadUrlMutation = useMutation(api.inbox.generateUploadUrl);
  const editInboxMutation = useMutation(api.inbox.editMessage);
  const deleteInboxMutation = useMutation(api.inbox.deleteMessage);
  const markReadMutation = useMutation(api.inbox.markRead);
  const muteMutation = useMutation(api.inbox.setMuted);

  const sendChatMutation = useMutation(api.chat.sendMessage);
  const toggleReactionMutation = useMutation(api.chat.toggleReaction);
  const createZoneMutation = useMutation(api.chat.createZone);
  const deleteZoneMutation = useMutation(api.chat.deleteZone);
  const createCrewMutation = useMutation(api.chat.createCrew);
  const updateCrewSettingsMutation = useMutation(api.chat.updateCrewSettings);
  const joinCrewMutation = useMutation(api.chat.joinCrew);
  const leaveCrewMutation = useMutation(api.chat.leaveCrew);
  const inviteCrewMemberMutation = useMutation(api.chat.inviteCrewMember);
  const respondCrewInvitationMutation = useMutation(api.chat.respondCrewInvitation);
  const removeCrewMemberMutation = useMutation(api.chat.removeCrewMember);
  const setCrewMemberRoleMutation = useMutation(api.chat.setCrewMemberRole);
  const transferCrewOwnershipMutation = useMutation(api.chat.transferCrewOwnership);
  const deleteCrewMutation = useMutation(api.chat.deleteCrew);
  const createCrewChannelMutation = useMutation(api.chat.createCrewChannel);
  const sendCrewChannelMessageMutation = useMutation(api.chat.sendCrewChannelMessage);
  const heartbeatCrewPresenceMutation = useMutation(api.chat.heartbeatCrewPresence);
  const leaveCrewPresenceMutation = useMutation(api.chat.leaveCrewPresence);

  const startCallMutation = useMutation(api.calls.start);
  const joinCallMutation = useMutation(api.calls.join);
  const acceptCallMutation = useMutation(api.calls.accept);
  const declineCallMutation = useMutation(api.calls.decline);
  const leaveCallMutation = useMutation(api.calls.leave);
  const heartbeatCallMutation = useMutation(api.calls.heartbeat);
  const endCallMutation = useMutation(api.calls.end);
  const setCallMediaMutation = useMutation(api.calls.setMedia);
  const sendCallMessageMutation = useMutation(api.calls.sendMessage);
  const inviteToCallMutation = useMutation(api.calls.invite);
  const kickFromCallMutation = useMutation(api.calls.kickParticipant);
  const transferCallHostMutation = useMutation(api.calls.transferHost);

  const joinVoiceMutation = useMutation(api.voiceChannels.join);
  const leaveVoiceMutation = useMutation(api.voiceChannels.leave);
  const setVoiceMediaMutation = useMutation(api.voiceChannels.setMedia);
  const heartbeatVoiceMutation = useMutation(api.voiceChannels.heartbeat);

  const createPartyMutation = useMutation(api.watchParty.create);
  const controlPartyMutation = useMutation(api.watchParty.control);
  const endPartyMutation = useMutation(api.watchParty.end);

  const setMusicLikeMutation = useMutation(api.music.setTrackLike);
  const createMusicPlaylistMutation = useMutation(api.music.createPlaylist);
  const updateMusicPlaylistMutation = useMutation(api.music.updatePlaylist);
  const deleteMusicPlaylistMutation = useMutation(api.music.deletePlaylist);
  const addMusicPlaylistTrackMutation = useMutation(api.music.addPlaylistTrack);
  const removeMusicPlaylistTrackMutation = useMutation(api.music.removePlaylistTrack);

  // Merge legacy per-owner DM copies into one shared thread per pair, once per
  // browser session. The mutation is idempotent; mark it done only after it
  // succeeds so a failed attempt retries on the next page load.
  useEffect(() => {
    if (!ownerKey || !convexClient) return;
    const flag = `wryxhub-dm-repair-v1:${ownerKey}`;
    try {
      if (window.sessionStorage.getItem(flag)) return;
    } catch {
      // Storage blocked: still run the idempotent repair.
    }
    void withTimeout(repairDmThreadsMutation({}), 8000)
      .then(() => {
        try {
          window.sessionStorage.setItem(flag, '1');
        } catch {
          // Storage blocked: the idempotent repair runs again next load.
        }
      })
      .catch((error) => console.warn('[wryxhub backend] DM repair failed', error));
  }, [ownerKey, repairDmThreadsMutation]);

  const viewerProfileName = (viewerProfileRow as ViewerProfile | null | undefined)?.name ?? callerName;
  const viewerLocalPart = callerEmail.split('@')[0] ?? '';

  // Live avatar directory keyed by primary user id. Every source query below
  // reads `users` rows reactively, so an avatar change re-runs this map and all
  // `<UserAvatar userId=... />` instances refresh without a reload.
  const userProfiles = useMemo<Record<string, UserAvatarProfile> | undefined>(() => {
    const map: Record<string, UserAvatarProfile> = {};
    const put = (
      id: string | undefined,
      name: string | undefined,
      avatarUrl?: string,
      avatarUpdatedAt?: number,
    ) => {
      if (!id) return;
      const existing = map[id];
      const next: UserAvatarProfile = {
        id,
        name: name?.trim() || existing?.name || 'Member',
        avatarUrl: avatarUrl ?? existing?.avatarUrl,
        avatarUpdatedAt: avatarUpdatedAt ?? existing?.avatarUpdatedAt,
      };
      if (!existing || (next.avatarUpdatedAt ?? 0) >= (existing.avatarUpdatedAt ?? 0)) {
        map[id] = next;
      }
    };

    const viewer = viewerProfileRow as ViewerProfile | null | undefined;
    if (viewer?.userId) {
      put(viewer.userId, viewer.name, viewer.avatarUrl, viewer.avatarUpdatedAt);
    }
    for (const friend of (friendRows as FriendProfile[] | undefined) ?? []) {
      put(friend.id, friend.name, friend.avatarUrl, friend.avatarUpdatedAt);
    }
    const requests = friendRequestRows as
      | { incoming: FriendRequestView[]; outgoing: FriendRequestView[] }
      | undefined;
    for (const request of [...(requests?.incoming ?? []), ...(requests?.outgoing ?? [])]) {
      put(
        request.user.id,
        request.user.name,
        request.user.avatarUrl,
        request.user.avatarUpdatedAt,
      );
    }
    for (const suggestion of (friendSuggestionRows as FriendProfile[] | undefined) ?? []) {
      put(suggestion.id, suggestion.name, suggestion.avatarUrl, suggestion.avatarUpdatedAt);
    }
    for (const thread of threadRows ?? []) {
      for (const member of thread.members) {
        put(
          member.userId ? String(member.userId) : undefined,
          member.name,
          member.avatar,
          member.avatarUpdatedAt,
        );
      }
      for (const message of thread.messages) {
        put(
          message.authorUserId ? String(message.authorUserId) : undefined,
          message.authorName,
          message.authorAvatar,
          message.authorAvatarUpdatedAt,
        );
      }
    }
    return map;
  }, [
    viewerProfileRow,
    friendRows,
    friendRequestRows,
    friendSuggestionRows,
    threadRows,
  ]);

  const inboxThreads = useMemo<InboxMessage[] | undefined>(() => {
    if (!threadRows) return undefined;
    return threadRows.map((thread) => {
      const [opener, ...rest] = thread.messages;
      // A shared DM thread is shown under the other friend's name and avatar,
      // so each side sees the conversation with their friend.
      const viewerNames = [viewerProfileName, callerName, viewerLocalPart]
        .filter(Boolean)
        .map((name) => name.trim().toLowerCase());
      const peer =
        thread.kind === 'dm'
          ? thread.members.find(
              (member) => !viewerNames.includes(member.name.trim().toLowerCase()),
            )
          : undefined;
      const displayTitle = peer?.name ?? thread.title;
      const displayAvatar = peer ? peer.avatar : thread.avatar;
      const displayAvatarUpdatedAt = peer?.avatarUpdatedAt;
      const displayInitials = peer ? peer.initials : thread.initials;
      const displayUserId = peer?.userId;
      const openerAuthor = opener?.authorName ?? displayTitle;
      // Resolve quoted replies inside this thread (ids are thread-local rows).
      const byId = new Map(
        thread.messages.map((message) => [message._id as string, message])
      );
      const quoteOf = (id?: string) => {
        if (!id) return undefined;
        const quoted = byId.get(id);
        if (!quoted) return undefined;
        return {
          id: quoted._id,
          author: quoted.authorName,
          text: quoted.deletedAt ? 'Message deleted' : quoted.text,
        };
      };
      return {
        id: thread.externalId,
        senderUserId: displayUserId ? String(displayUserId) : undefined,
        senderName: displayTitle,
        senderAvatar: displayAvatar,
        senderAvatarUpdatedAt: displayAvatarUpdatedAt,
        senderInitials: displayInitials,
        senderRingClass: thread.ringClass,
        isBot: thread.isBot,
        isGroup: thread.kind === 'clan',
        botIcon: thread.botIcon,
        tag: thread.tag,
        tagStyleClass: thread.tagStyleClass,
        summary: thread.summary,
        detailText: opener?.text ?? '',
        detailAuthor: openerAuthor,
        detailUserId: opener?.authorUserId ? String(opener.authorUserId) : undefined,
        detailAvatar: opener?.authorAvatar,
        detailAvatarUpdatedAt: opener?.authorAvatarUpdatedAt,
        detailInitials: opener?.authorInitials,
        detailKind: opener?.kind,
        detailCallStatus: opener?.callStatus,
        channelLabel: thread.channelLabel,
        timestamp: opener?.timestamp ?? '',
        unread: thread.unreadCount > 0,
        muted: thread.muted,
        category: thread.category,
        detailId: opener?._id,
        detailCreatedAt: opener?.createdAt,
        detailEdited: Boolean(opener?.editedAt),
        detailDeleted: Boolean(opener?.deletedAt),
        detailReplyTo: quoteOf(opener?.replyToMessageId),
        detailAttachment: opener?.attachment,
        replies: rest.map((message) => ({
          id: message._id,
          author: message.authorName,
          authorUserId: message.authorUserId ? String(message.authorUserId) : undefined,
          authorAvatar: message.authorAvatar,
          authorAvatarUpdatedAt: message.authorAvatarUpdatedAt,
          authorInitials: message.authorInitials,
          text: message.text,
          kind: message.kind,
          callStatus: message.callStatus,
          timestamp: message.timestamp,
          createdAt: message.createdAt,
          edited: Boolean(message.editedAt),
          deleted: Boolean(message.deletedAt),
          replyTo: quoteOf(message.replyToMessageId),
          attachment: message.attachment,
        })),
        members: thread.members.map((member) => ({
          userId: member.userId ? String(member.userId) : undefined,
          name: member.name,
          avatar: member.avatar,
          avatarUpdatedAt: member.avatarUpdatedAt,
          initials: member.initials,
        })),
      } satisfies InboxMessage;
    });
  }, [threadRows, viewerProfileName, callerName, viewerLocalPart]);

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
      createdBy: callerEmail,
      members: [],
      shieldOn: zone.shieldOn,
      bitrate: zone.bitrate,
      bannerImage: zone.bannerImage,
    }));
  }, [zoneRows, callerEmail]);

  const crews = useMemo<DiscoverCrew[] | undefined>(() => {
    if (!crewRows) return undefined;
    return crewRows.map((crew) => ({
      id: String(crew.id ?? crew.externalId),
      name: crew.name,
      category: crew.category ?? 'esports',
      members: crew.members ?? 0,
      online: crew.online ?? 0,
      image: crew.image ?? '',
      joined: Boolean(crew.joined),
      description: crew.description,
      featured: Boolean(crew.featured),
      visibility: crew.visibility === 'private' ? 'private' : 'public',
      maxMembers: crew.maxMembers ?? 50,
      allowMemberInvites: crew.allowMemberInvites !== false,
      isDefault: Boolean(crew.isDefault),
      ownerId: crew.ownerId,
      ownerName: crew.ownerName ?? 'Crew owner',
      role: crew.role ?? null,
      invited: Boolean(crew.invited),
      createdAt: crew.createdAt ?? 0,
      updatedAt: crew.updatedAt ?? 0,
    }));
  }, [crewRows]);

  const crewDetails = useMemo<CrewDetails | null | undefined>(() => {
    if (!activeCrewId) return undefined;
    if (crewDetailsRow === undefined) return undefined;
    return crewDetailsRow as CrewDetails | null;
  }, [crewDetailsRow, activeCrewId]);

  const crewInvitations = useMemo<CrewInvitationView[] | undefined>(() => {
    if (!crewInvitationRows) return undefined;
    return crewInvitationRows as CrewInvitationView[];
  }, [crewInvitationRows]);

  const crewChannelMessages = useMemo<CrewChannelMessage[] | undefined>(() => {
    if (!crewChannelMessageRows) return undefined;
    return crewChannelMessageRows as CrewChannelMessage[];
  }, [crewChannelMessageRows]);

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

  const activeCall = useMemo<ActiveCallInfo | null | undefined>(() => {
    if (!callRow) return undefined;
    const self = callRow.participants.find(
      (person) => String(person._id) === String(callRow.selfParticipantId ?? '')
    );
    return {
      clientKey: callRow.clientKey,
      title: callRow.title,
      kind: callRow.kind,
      scope: callRow.scope,
      status: callRow.status,
      role: self?.role ?? 'guest',
      participantStatus: self?.status ?? 'left',
      startedBy: callRow.startedBy,
      threadId: callRow.threadExternalId,
      zoneId: callRow.zoneExternalId,
    };
  }, [callRow, callerEmail, callerName]);

  const activeCallParticipants = useMemo<CallParticipant[] | undefined>(() => {
    if (!callRow) return undefined;
    return callRow.participants.map((person) => ({
      id: person._id,
      name: person.name,
      email: person.email,
      avatar: person.avatar,
      initials: person.initials,
      status: person.status,
      isMuted: person.isMuted,
      isCameraOn: person.isCameraOn,
      isScreenSharing: person.isScreenSharing,
    }));
  }, [callRow]);

  const incomingCalls = useMemo<IncomingCall[] | undefined>(() => {
    if (!incomingRows) return undefined;
    return incomingRows.map((row) => ({
      clientKey: row.clientKey,
      title: row.title,
      kind: row.kind,
      scope: row.scope,
      startedBy: row.startedBy,
      startedAt: row.startedAt,
      threadId: row.threadExternalId,
      zoneId: row.zoneExternalId,
    }));
  }, [incomingRows]);

  const voicePresence = useMemo<VoiceChannelPresence[] | undefined>(() => {
    if (!voiceRows) return undefined;
    return voiceRows.map((row) => ({
      zoneId: row.zoneExternalId,
      name: row.name,
      email: row.email,
      avatar: row.avatar,
      status: row.status,
      isMuted: row.isMuted,
      isDeafened: row.isDeafened,
      isCameraOn: row.isCameraOn,
      isScreenSharing: row.isScreenSharing,
      callClientKey: row.callClientKey,
    }));
  }, [voiceRows]);

  const watchParty = useMemo<WatchPartyState | null | undefined>(() => {
    if (partyRow === undefined) return undefined;
    if (!partyRow || partyRow.status === 'ended') return null;
    const canControl = Boolean(
      (callerEmail && partyRow.hostEmail && callerEmail === partyRow.hostEmail) ||
        (callerName && callerName === partyRow.hostName),
    );
    return {
      clientKey: partyRow.clientKey,
      sourceUrl: partyRow.sourceUrl,
      embedUrl: partyRow.embedUrl,
      sourceKind: partyRow.sourceKind,
      sourceTitle: partyRow.sourceTitle,
      isPlaying: partyRow.isPlaying,
      positionSeconds: partyRow.positionSeconds,
      playbackRate: partyRow.playbackRate,
      hostName: partyRow.hostName,
      canControl,
      status: partyRow.status,
      updatedAt: partyRow.updatedAt,
    };
  }, [partyRow, callerEmail, callerName]);

  const friendAction = async (run: () => Promise<FriendActionResult>): Promise<FriendActionResult> => {
    try {
      return await run();
    } catch (error) {
      return {
        status: 'error',
        message: error instanceof Error ? error.message : 'Friend action failed.',
      };
    }
  };

  const crewAction = async (
    run: () => Promise<unknown>,
  ): Promise<CrewActionResult> => {
    try {
      const result = (await withTimeout(run(), 8000)) as Partial<CrewActionResult> | null;
      return {
        ok: result?.ok !== false,
        message: result?.message ?? 'Crew updated.',
        crewId: result?.crewId,
        externalId: result?.externalId,
        channelId: result?.channelId,
        invitationId: result?.invitationId,
      };
    } catch (error) {
      const raw = error instanceof Error ? error.message : 'Crew action failed.';
      return {
        ok: false,
        message: raw.replace(/^(Uncaught )?Error:\s*/i, ''),
      };
    }
  };

  const actions: BackendActions = {
    ensureUser: (input) =>
      fire(
        ensureUserMutation({
          email: input.email,
          name: input.name,
          username: input.username,
          avatarUrl: input.avatarUrl,
          ownerKey: input.ownerKey ?? ownerKey,
          status: 'online',
        }),
      ),
    updatePresence: (status) =>
      fire(
        updatePresenceMutation({
          email: callerEmail || undefined,
          name: callerName || undefined,
          ownerKey,
          status,
        }),
      ),
    updateAvatar: (avatarUrl) =>
      fire(
        updateAvatarMutation({
          avatarUrl,
          email: callerEmail || undefined,
          name: callerName || undefined,
          ownerKey,
        }),
      ),
    claimUsername: (username) =>
      friendAction(async () =>
        (await withTimeout(
          claimUsernameMutation({
            ...friendIdentity,
            username,
          }),
          8000
        )) as FriendActionResult,
      ),
    sendFriendRequest: (input) =>
      friendAction(async () =>
        (await withTimeout(
          sendFriendRequestMutation({
            ...friendIdentity,
            ownerKey,
            identifier: input.identifier,
            targetUserId: input.targetUserId,
          }),
          8000
        )) as FriendActionResult,
      ),
    respondToFriendRequest: (requestId, action) =>
      friendAction(async () =>
        (await withTimeout(
          respondFriendRequestMutation({
            ...friendIdentity,
            ownerKey,
            requestId: requestId as never,
            action,
          }),
          8000
        )) as FriendActionResult,
      ),
    removeFriend: async (friendId) => {
      try {
        await withTimeout(
          removeFriendMutation({
            ...friendIdentity,
            ownerKey,
            friendId: friendId as never,
          }),
          8000
        );
      } catch (error) {
        console.warn('[wryxhub friends]', error);
      }
    },
    sendInboxMessage: (threadId, authorName, text, replyToMessageId, attachment) =>
      fire(
        sendInboxMutation({
          threadExternalId: threadId,
          ownerKey,
          authorName,
          authorEmail: callerEmail || undefined,
          text,
          timestamp: clockLabel(Date.now()),
          // Convex ids are opaque strings here; the mutation validates them.
          replyToMessageId: replyToMessageId as never,
          attachment: attachment
            ? {
                kind: attachment.kind,
                storageId: attachment.storageId as never,
                url: attachment.url,
                name: attachment.name,
                size: attachment.size,
                mimeType: attachment.mimeType,
                durationSec: attachment.durationSec,
              }
            : undefined,
        })
      ),
    uploadInboxAttachment: async (file) => {
      try {
        const postUrl = await uploadUrlMutation();
        const response = await fetch(postUrl, {
          method: 'POST',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file,
        });
        if (!response.ok) return null;
        const result = (await response.json()) as { storageId?: string };
        return result.storageId ? { storageId: result.storageId } : null;
      } catch (error) {
        console.warn('[wryxhub backend] attachment upload failed', error);
        return null;
      }
    },
    editInboxMessage: (messageId, authorName, text) =>
      fire(editInboxMutation({ messageId: messageId as never, authorName, text })),
    deleteInboxMessage: (messageId, authorName) =>
      fire(deleteInboxMutation({ messageId: messageId as never, authorName })),
    markInboxRead: (threadId) =>
      fire(markReadMutation({ threadExternalId: threadId, ownerKey })),
    setInboxMuted: (threadId, muted) =>
      fire(muteMutation({ threadExternalId: threadId, ownerKey, muted })),

    sendChatMessage: (message) =>
      fire(
        sendChatMutation({
          ownerKey,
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
    setActiveCrew: (crewId) => {
      setActiveCrewId(crewId);
      setActiveCrewChannel((current) =>
        current && current.crewId === crewId ? current : null,
      );
    },
    setActiveCrewChannel: (crewId, channelId) => {
      setActiveCrewChannel(crewId && channelId ? { crewId, channelId } : null);
    },
    createCrew: (input) =>
      crewAction(() =>
        createCrewMutation({
          ...friendIdentity,
          name: input.name,
          description: input.description,
          visibility: input.visibility,
          maxMembers: input.maxMembers,
        }),
      ),
    updateCrewSettings: (crewId, input) =>
      crewAction(() =>
        updateCrewSettingsMutation({
          ...friendIdentity,
          crewExternalId: crewId,
          ...input,
        }),
      ),
    joinCrew: (crewId) =>
      crewAction(() =>
        joinCrewMutation({ ...friendIdentity, crewExternalId: crewId }),
      ),
    leaveCrew: (crewId) =>
      crewAction(() =>
        leaveCrewMutation({ ...friendIdentity, crewExternalId: crewId }),
      ),
    inviteCrewMember: (crewId, input) =>
      crewAction(() =>
        inviteCrewMemberMutation({
          ...friendIdentity,
          crewExternalId: crewId,
          inviteeUserId: input.inviteeUserId,
          identifier: input.identifier,
        }),
      ),
    respondCrewInvitation: (invitationId, action) =>
      crewAction(() =>
        respondCrewInvitationMutation({
          ...friendIdentity,
          invitationId,
          action,
        }),
      ),
    removeCrewMember: (crewId, userId) =>
      crewAction(() =>
        removeCrewMemberMutation({
          ...friendIdentity,
          crewExternalId: crewId,
          userId,
        }),
      ),
    setCrewMemberRole: (crewId, userId, role) =>
      crewAction(() =>
        setCrewMemberRoleMutation({
          ...friendIdentity,
          crewExternalId: crewId,
          userId,
          role,
        }),
      ),
    transferCrewOwnership: (crewId, newOwnerUserId) =>
      crewAction(() =>
        transferCrewOwnershipMutation({
          ...friendIdentity,
          crewExternalId: crewId,
          newOwnerUserId,
        }),
      ),
    deleteCrew: (crewId) =>
      crewAction(() =>
        deleteCrewMutation({ ...friendIdentity, crewExternalId: crewId }),
      ),
    createCrewChannel: (crewId, input) =>
      crewAction(() =>
        createCrewChannelMutation({
          ...friendIdentity,
          crewExternalId: crewId,
          name: input.name,
          type: input.type,
        }),
      ),
    sendCrewChannelMessage: (crewId, channelId, text) =>
      crewAction(() =>
        sendCrewChannelMessageMutation({
          ...friendIdentity,
          crewExternalId: crewId,
          channelId,
          text,
        }),
      ),
    heartbeatCrewPresence: (crewIds, sessionId) =>
      fire(
        heartbeatCrewPresenceMutation({
          ...friendIdentity,
          crewExternalIds: crewIds,
          sessionId,
        }),
      ),
    leaveCrewPresence: (crewIds, sessionId) =>
      fire(
        leaveCrewPresenceMutation({
          ...friendIdentity,
          crewExternalIds: crewIds,
          sessionId,
        }),
      ),

    toggleReaction: (messageId, reactionId) =>
      fire(
        toggleReactionMutation({
          messageExternalId: messageId,
          reactionId,
          ownerKey,
        })
      ),
    createZone: (zone) =>
      fire(
        createZoneMutation({
          externalId: zone.id,
          ownerKey,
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
    deleteZone: (zoneId) => fire(deleteZoneMutation({ externalId: zoneId, ownerKey })),

    startCall: (input, startedBy, caller) =>
      fire(
        startCallMutation({
          clientKey: input.clientKey,
          kind: input.kind,
          scope: input.scope,
          title: input.title,
          threadExternalId: input.threadId,
          zoneExternalId: input.zoneId,
          startedBy,
          name: caller?.name ?? startedBy,
          email: caller?.email,
          participants: input.participants,
          timestamp: clockLabel(Date.now()),
        })
      ),
    joinCall: (clientKey, caller) =>
      fire(joinCallMutation({ clientKey, name: caller.name, email: caller.email })),
    acceptCall: (clientKey, caller) =>
      fire(acceptCallMutation({ clientKey, name: caller.name, email: caller.email })),
    declineCall: (clientKey, caller) =>
      fire(
        declineCallMutation({
          clientKey,
          name: caller.name,
          email: caller.email,
          timestamp: clockLabel(Date.now()),
        })
      ),
    leaveCall: (clientKey, caller) =>
      fire(leaveCallMutation({ clientKey, name: caller.name, email: caller.email })),
    heartbeatCall: (clientKey, caller) =>
      fire(
        heartbeatCallMutation({
          clientKey,
          name: caller.name,
          email: caller.email,
        })
      ),
    endCall: (clientKey, caller, endForAll = true) =>
      fire(
        endCallMutation({
          clientKey,
          name: caller?.name ?? callerName,
          email: caller?.email ?? callerEmail,
          endForAll,
          timestamp: clockLabel(Date.now()),
        })
      ),
    setActiveCall: (clientKey) => setActiveCallKey(clientKey),
    setCallMedia: (clientKey, caller, patch) =>
      fire(
        setCallMediaMutation({
          clientKey,
          name: caller.name,
          email: caller.email,
          ...patch,
        })
      ),
    sendCallMessage: (clientKey, caller, text) =>
      fire(
        sendCallMessageMutation({
          clientKey,
          name: caller.name,
          email: caller.email,
          authorName: caller.name,
          text,
        })
      ),
    inviteToCall: (clientKey, participants, caller) =>
      fire(
        inviteToCallMutation({
          clientKey,
          name: caller.name,
          email: caller.email,
          participants,
        })
      ),
    kickFromCall: (clientKey, participantId, caller) =>
      fire(
        kickFromCallMutation({
          clientKey,
          participantId,
          name: caller.name,
          email: caller.email,
        })
      ),
    transferCallHost: (clientKey, participantId, caller) =>
      fire(
        transferCallHostMutation({
          clientKey,
          participantId,
          name: caller.name,
          email: caller.email,
        })
      ),
    getWebRTCConfig: async (clientKey, caller, audioMuted, videoMuted) => {
      if (!clientKey || !convexClient) return null;
      try {
        // Joining is idempotent and ensures the guest's accepted invitation is
        // marked joined before media starts.
        await withTimeout(
          convexClient.mutation(api.calls.join, {
            clientKey,
            name: caller.name,
            email: caller.email,
          }),
          8000
        );
        let call = null;
        for (let attempt = 0; attempt < 6 && !call; attempt += 1) {
          call = await withTimeout(
            convexClient.query(api.calls.getByClientKey, {
              clientKey,
              name: caller.name,
              email: caller.email,
            }),
            8000
          );
          if (!call) {
            await new Promise((resolve) => setTimeout(resolve, 150));
          }
        }
        if (!call) return null;
        const roomName =
          call.webrtcRoomName ??
          `wryxhub-${call.clientKey.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`.slice(0, 64);

        const selfParticipantId = call.selfParticipantId ?? null;
        const self = call.participants.find(
          (person) => String(person._id) === String(selfParticipantId ?? '')
        );

        // TURN is optional: mint relay credentials server-side (env-driven) so
        // mobile/cross-NAT calls can fall back to a relay. Unconfigured
        // deployments simply get the public STUN list back.
        let iceServers: RTCIceServer[] = DEFAULT_ICE_SERVERS;
        try {
          const turn = await withTimeout(
            convexClient.mutation(api.signaling.getTurnCredentials, {
              name: caller.name,
              email: caller.email,
            }),
            5000
          );
          if (turn?.iceServers?.length) {
            iceServers = turn.iceServers as RTCIceServer[];
          }
        } catch (error) {
          console.warn('[wryxhub webrtc] TURN unavailable; using STUN only', error);
        }

        return {
          configured: true,
          roomName,
          iceServers,
          startWithAudioMuted: audioMuted ?? false,
          startWithVideoMuted: videoMuted ?? call.kind === 'voice',
          kind: call.kind,
          title: call.title,
          callClientKey: clientKey,
          maxParticipants: call.maxParticipants ?? 6,
          role: self?.role ?? (call.startedBy === caller.name ? 'host' : 'guest'),
          selfParticipantId,
          reason: null,
          expiresAt: null,
        } satisfies WebRTCRoomConfig;
      } catch (error) {
        console.warn('[wryxhub webrtc] Could not load room config', error);
        return null;
      }
    },

    joinVoiceChannel: (zoneId, caller, callClientKey, zoneName) =>
      fire(
        joinVoiceMutation({
          zoneExternalId: zoneId,
          zoneName,
          name: caller.name,
          email: caller.email,
          callClientKey,
        })
      ),
    leaveVoiceChannel: (zoneId, caller) =>
      fire(
        leaveVoiceMutation({
          zoneExternalId: zoneId,
          name: caller.name,
          email: caller.email,
        })
      ),
    setVoiceMedia: (zoneId, caller, patch) =>
      fire(
        setVoiceMediaMutation({
          zoneExternalId: zoneId,
          name: caller.name,
          email: caller.email,
          ...patch,
        })
      ),
    heartbeatVoiceChannel: (zoneId, caller) =>
      fire(
        heartbeatVoiceMutation({
          zoneExternalId: zoneId,
          name: caller.name,
          email: caller.email,
        })
      ),

    createWatchParty: async (clientKey, sourceUrl, sourceTitle, caller) => {
      try {
        await createPartyMutation({
          clientKey,
          sourceUrl,
          sourceTitle,
          name: caller.name,
          email: caller.email,
        });
        return true;
      } catch (error) {
        console.warn('[wryxhub watch party]', error);
        return false;
      }
    },
    controlWatchParty: async (clientKey, patch, caller) => {
      try {
        await controlPartyMutation({
          clientKey,
          ...patch,
          name: caller.name,
          email: caller.email,
        });
        return true;
      } catch (error) {
        console.warn('[wryxhub watch party]', error);
        return false;
      }
    },
    endWatchParty: async (clientKey, caller) => {
      try {
        await endPartyMutation({
          clientKey,
          name: caller.name,
          email: caller.email,
        });
        return true;
      } catch (error) {
        console.warn('[wryxhub watch party]', error);
        return false;
      }
    },

    setMusicLike: async (track: JamendoTrackSnapshot, liked) => {
      if (!ownerKey) return false;
      try {
        const result = await withTimeout(
          setMusicLikeMutation({ ownerKey, track, liked }),
          8000,
        );
        return Boolean(result?.liked);
      } catch (error) {
        console.warn('[wryxhub music] like failed', error);
        return false;
      }
    },
    createMusicPlaylist: async (input) => {
      if (!ownerKey) return null;
      try {
        const result = await withTimeout(
          createMusicPlaylistMutation({
            ownerKey,
            name: input.name,
            description: input.description,
          }),
          8000,
        );
        return result?.id ? String(result.id) : null;
      } catch (error) {
        console.warn('[wryxhub music] create playlist failed', error);
        return null;
      }
    },
    updateMusicPlaylist: async (playlistId, patch) => {
      if (!ownerKey) return false;
      try {
        await withTimeout(
          updateMusicPlaylistMutation({
            ownerKey,
            playlistId: playlistId as never,
            name: patch.name,
            description: patch.description,
          }),
          8000,
        );
        return true;
      } catch (error) {
        console.warn('[wryxhub music] update playlist failed', error);
        return false;
      }
    },
    deleteMusicPlaylist: async (playlistId) => {
      if (!ownerKey) return false;
      try {
        await withTimeout(
          deleteMusicPlaylistMutation({
            ownerKey,
            playlistId: playlistId as never,
          }),
          8000,
        );
        return true;
      } catch (error) {
        console.warn('[wryxhub music] delete playlist failed', error);
        return false;
      }
    },
    addMusicPlaylistTrack: async (playlistId, track) => {
      if (!ownerKey) return false;
      try {
        const result = await withTimeout(
          addMusicPlaylistTrackMutation({
            ownerKey,
            playlistId: playlistId as never,
            track,
          }),
          8000,
        );
        return Boolean(result);
      } catch (error) {
        console.warn('[wryxhub music] add track to playlist failed', error);
        return false;
      }
    },
    removeMusicPlaylistTrack: async (playlistId, trackId) => {
      if (!ownerKey) return false;
      try {
        const result = await withTimeout(
          removeMusicPlaylistTrackMutation({
            ownerKey,
            playlistId: playlistId as never,
            trackId,
          }),
          8000,
        );
        return Boolean(result?.removed);
      } catch (error) {
        console.warn('[wryxhub music] remove track from playlist failed', error);
        return false;
      }
    },
  };

  const musicLikes = useMemo<MusicLikedTrack[] | undefined>(() => {
    if (!musicLibraryRow) return undefined;
    return musicLibraryRow.likes.map((row) => ({
      id: row.id,
      title: row.title,
      artist: row.artist,
      artistId: row.artistId,
      album: row.album,
      albumId: row.albumId,
      coverImage: row.coverImage,
      durationSec: row.durationSec,
      vibe: row.vibe,
      streamUrl: row.streamUrl,
      nonCommercial: row.nonCommercial,
      licenseCcurl: row.licenseCcurl,
      createdAt: row.createdAt,
    }));
  }, [musicLibraryRow]);

  const musicPlaylists = useMemo<MusicUserPlaylist[] | undefined>(() => {
    if (!musicLibraryRow) return undefined;
    return musicLibraryRow.playlists.map((playlist) => ({
      id: String(playlist._id),
      name: playlist.name,
      description: playlist.description,
      createdAt: playlist.createdAt,
      updatedAt: playlist.updatedAt,
      tracks: playlist.tracks.map((track) => ({
        id: track.id,
        title: track.title,
        artist: track.artist,
        artistId: track.artistId,
        album: track.album,
        albumId: track.albumId,
        coverImage: track.coverImage,
        durationSec: track.durationSec,
        vibe: track.vibe,
        streamUrl: track.streamUrl,
        nonCommercial: track.nonCommercial,
        licenseCcurl: track.licenseCcurl,
        position: track.position,
        addedAt: track.addedAt,
      })),
    }));
  }, [musicLibraryRow]);

  const value: BackendBridge = {
    enabled: true,
    inboxThreads,
    userProfiles,
    viewerProfile: viewerProfileRow as ViewerProfile | null | undefined,
    friendList: friendRows as FriendProfile[] | undefined,
    friendRequestsLive: friendRequestRows as
      | { incoming: FriendRequestView[]; outgoing: FriendRequestView[] }
      | undefined,
    friendSuggestions: friendSuggestionRows as FriendProfile[] | undefined,
    chatMessages,
    zones,
    crews,
    crewDetails,
    crewInvitations,
    crewChannelMessages,
    activeCallMessages,
    activeCall,
    activeCallParticipants,
    incomingCalls,
    voicePresence,
    watchParty,
    musicLikes,
    musicPlaylists,
    actions,
  };

  return (
    <BackendContext.Provider value={value}>{children}</BackendContext.Provider>
  );
};
