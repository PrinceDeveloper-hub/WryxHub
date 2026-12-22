import { createContext, useContext } from 'react';
import type { JamendoTrackSnapshot } from '../../shared/jamendo';
import type {
  ActiveCallInfo,
  CallParticipant,
  ChatMessage,
  CrewActionResult,
  CrewChannelMessage,
  CrewDetails,
  CrewInvitationView,
  CrewRole,
  CrewVisibility,
  DiscoverCrew,
  FriendActionResult,
  FriendProfile,
  FriendRequestView,
  InboxAttachment,
  InboxMessage,
  IncomingCall,
  VoiceChannelPresence,
  PresenceStatus,
  UserAvatarProfile,
  ViewerProfile,
  WatchPartyState,
  WebRTCRoomConfig,
  ZoneItem,
} from '../types';

/**
 * Bridge between the demo UI and the Convex deployment.
 *
 * The whole workspace is local-first: every screen keeps working with the
 * bundled demo data. When `VITE_CONVEX_URL` is configured, ConvexBackendProvider
 * fills this context so messages, inbox threads, calls, voice presence and
 * Watch Party state are also persisted in Convex and streamed back live.
 */

export interface CallChatLine {
  id: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  timestamp: string;
}

export interface CallIdentity {
  name: string;
  email?: string;
}

export interface CallStartInput {
  clientKey: string;
  kind: 'voice' | 'video';
  scope: 'direct' | 'clan' | 'party' | 'voice-channel';
  title: string;
  threadId?: string;
  zoneId?: string;
  participants: { name: string; email?: string; avatar?: string; initials?: string }[];
}

/** A liked song stored in WryxHub's own database (owner-scoped). */
export interface MusicLikedTrack extends JamendoTrackSnapshot {
  createdAt: number;
}

/** A track inside a personal playlist, in playlist order. */
export interface MusicUserPlaylistTrack extends JamendoTrackSnapshot {
  position: number;
  addedAt: number;
}

/** A user-created playlist stored in WryxHub's own database. */
export interface MusicUserPlaylist {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
  tracks: MusicUserPlaylistTrack[];
}

export interface BackendActions {
  /** Register/update the signed-in user row and start presence. */
  ensureUser: (input: {
    name: string;
    email: string;
    username?: string;
    avatarUrl?: string;
    ownerKey?: string;
  }) => void;
  /** Presence heartbeat. */
  updatePresence: (status: PresenceStatus) => void;
  /** Update the signed-in user's primary avatar so every live view refreshes. */
  updateAvatar: (avatarUrl: string) => void;
  /** Claim/change the unique username for the signed-in user. */
  claimUsername: (username: string) => Promise<FriendActionResult>;
  /** Send a friend request by username/email or user id. */
  sendFriendRequest: (input: {
    identifier?: string;
    targetUserId?: string;
  }) => Promise<FriendActionResult>;
  /** Accept, decline, or cancel a friend request. */
  respondToFriendRequest: (
    requestId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => Promise<FriendActionResult>;
  /** Remove a friend. */
  removeFriend: (friendId: string) => Promise<void>;
  sendInboxMessage: (
    threadId: string,
    authorName: string,
    text: string,
    replyToMessageId?: string,
    attachment?: InboxAttachment
  ) => Promise<void>;
  /** Opens (or creates) the shared DM thread with an accepted friend. */
  ensureDirectThread: (friendUserId: string) => Promise<FriendActionResult & { threadId?: string }>;
  /** Uploads a file to Supabase storage; null in local demo mode. */
  uploadInboxAttachment: (file: File) => Promise<{ storageId: string } | null>;
  /** Edit an own message; The server refuses after five minutes. */
  editInboxMessage: (messageId: string, authorName: string, text: string) => void;
  /** Soft-delete an own message. */
  deleteInboxMessage: (messageId: string, authorName: string) => void;
  markInboxRead: (threadId: string) => void;
  setInboxMuted: (threadId: string, muted: boolean) => void;

  sendChatMessage: (message: ChatMessage) => void;
  toggleReaction: (messageId: string, reactionId: string) => void;
  createZone: (zone: ZoneItem) => void;
  deleteZone: (zoneId: string) => void;

  /** Live shared crews: details are subscribed for the selected crew. */
  setActiveCrew: (crewId: string | null) => void;
  setActiveCrewChannel: (crewId: string | null, channelId: string | null) => void;
  createCrew: (input: {
    name: string;
    description: string;
    visibility: CrewVisibility;
    maxMembers: number;
  }) => Promise<CrewActionResult>;
  updateCrewSettings: (
    crewId: string,
    input: {
      name?: string;
      description?: string;
      visibility?: CrewVisibility;
      maxMembers?: number;
      allowMemberInvites?: boolean;
    }
  ) => Promise<CrewActionResult>;
  joinCrew: (crewId: string) => Promise<CrewActionResult>;
  leaveCrew: (crewId: string) => Promise<CrewActionResult>;
  inviteCrewMember: (
    crewId: string,
    input: { inviteeUserId?: string; identifier?: string }
  ) => Promise<CrewActionResult>;
  respondCrewInvitation: (
    invitationId: string,
    action: 'accept' | 'decline'
  ) => Promise<CrewActionResult>;
  removeCrewMember: (crewId: string, userId: string) => Promise<CrewActionResult>;
  setCrewMemberRole: (
    crewId: string,
    userId: string,
    role: Exclude<CrewRole, 'owner'>
  ) => Promise<CrewActionResult>;
  transferCrewOwnership: (crewId: string, newOwnerUserId: string) => Promise<CrewActionResult>;
  deleteCrew: (crewId: string) => Promise<CrewActionResult>;
  createCrewChannel: (
    crewId: string,
    input: { name: string; type: 'text' | 'voice' }
  ) => Promise<CrewActionResult>;
  sendCrewChannelMessage: (
    crewId: string,
    channelId: string,
    text: string
  ) => Promise<CrewActionResult>;
  heartbeatCrewPresence: (crewIds: string[], sessionId: string) => void;
  leaveCrewPresence: (crewIds: string[], sessionId: string) => void;

  /** Call lifecycle: Supabase metadata/invites/presence and native WebRTC signaling. */
  startCall: (input: CallStartInput, startedBy: string, caller?: CallIdentity) => void;
  joinCall: (clientKey: string, caller: CallIdentity) => void;
  acceptCall: (clientKey: string, caller: CallIdentity) => void;
  declineCall: (clientKey: string, caller: CallIdentity) => void;
  leaveCall: (clientKey: string, caller: CallIdentity) => void;
  heartbeatCall: (clientKey: string, caller: CallIdentity) => void;
  endCall: (clientKey: string, caller?: CallIdentity, endForAll?: boolean) => void;
  setActiveCall: (clientKey: string | null) => void;
  setCallMedia: (
    clientKey: string,
    caller: CallIdentity,
    patch: { isMuted?: boolean; isCameraOn?: boolean; isScreenSharing?: boolean }
  ) => void;
  sendCallMessage: (clientKey: string, caller: CallIdentity, text: string) => void;
  inviteToCall: (
    clientKey: string,
    participants: CallStartInput['participants'],
    caller: CallIdentity
  ) => void;
  kickFromCall: (clientKey: string, participantId: string, caller: CallIdentity) => void;
  transferCallHost: (clientKey: string, participantId: string, caller: CallIdentity) => void;
  getWebRTCConfig: (
    clientKey: string,
    caller: CallIdentity,
    audioMuted?: boolean,
    videoMuted?: boolean
  ) => Promise<WebRTCRoomConfig | null>;

  /** Zone voice channels. */
  joinVoiceChannel: (
    zoneId: string,
    caller: CallIdentity,
    callClientKey?: string,
    zoneName?: string
  ) => void;
  leaveVoiceChannel: (zoneId: string, caller: CallIdentity) => void;
  heartbeatVoiceChannel: (zoneId: string, caller: CallIdentity) => void;
  setVoiceMedia: (
    zoneId: string,
    caller: CallIdentity,
    patch: {
      isMuted?: boolean;
      isDeafened?: boolean;
      isCameraOn?: boolean;
      isScreenSharing?: boolean;
    }
  ) => void;

  /** Watch Party synchronization (host-controlled). */
  createWatchParty: (
    clientKey: string,
    sourceUrl: string,
    sourceTitle: string,
    caller: CallIdentity
  ) => Promise<boolean>;
  controlWatchParty: (
    clientKey: string,
    patch: {
      isPlaying?: boolean;
      positionSeconds?: number;
      playbackRate?: number;
      sourceUrl?: string;
      sourceTitle?: string;
    },
    caller: CallIdentity
  ) => Promise<boolean>;
  endWatchParty: (clientKey: string, caller: CallIdentity) => Promise<boolean>;

  /** Streams & Replays (isolated from Party calls). */
  createStream: (
    input: {
      externalId: string;
      title: string;
      description?: string;
      category?: string;
      thumbnailUrl?: string;
      maxViewers?: number;
      recordingEnabled?: boolean;
      clientKey?: string;
      webrtcRoomName?: string;
    },
    caller: CallIdentity
  ) => Promise<{ id: string; externalId: string; clientKey: string } | null>;
  endStream: (
    externalId: string,
    caller: CallIdentity
  ) => Promise<boolean>;
  joinStream: (
    externalId: string,
    viewerName?: string,
    viewerEmail?: string,
    clientKey?: string
  ) => Promise<{ ok: boolean; viewerId?: string; alreadyJoined?: boolean; reason?: string }>;
  leaveStream: (externalId: string) => Promise<void>;
  sendStreamSignal: (
    externalId: string,
    receiverId: string | undefined,
    type: string,
    payload?: string
  ) => Promise<{ ok: boolean }>;
  createClip: (
    input: {
      externalId: string;
      clipId: string;
      title: string;
      description?: string;
      startOffsetSec: number;
      endOffsetSec: number;
      durationSec: number;
      state?: string;
    },
    caller: CallIdentity
  ) => Promise<{ clipId: string; state: string } | null>;
  listLiveStreams: () => Promise<Array<{
    id: string;
    externalId: string;
    title: string;
    description: string;
    category: string;
    status: string;
    startedBy: string;
    startedByName: string;
    startedByEmail: string;
    startedAt: number;
    endedAt: number | null;
    viewerCount: number;
    maxViewers: number;
    thumbnailUrl: string | null;
    clientKey: string;
    webrtcRoomName: string;
    recordingEnabled: boolean;
    recordingPeerId: string | null;
    createdAt: number;
    updatedAt: number;
  }>>;
  getStream: (externalId: string, caller: CallIdentity) => Promise<{
    id: string;
    externalId: string;
    title: string;
    description: string;
    category: string;
    status: string;
    startedBy: string;
    startedByName: string;
    startedByEmail: string;
    startedAt: number;
    endedAt: number | null;
    viewerCount: number;
    maxViewers: number;
    thumbnailUrl: string | null;
    clientKey: string;
    webrtcRoomName: string;
    recordingEnabled: boolean;
    recordingPeerId: string | null;
    createdAt: number;
    updatedAt: number;
  } | null>;

  /** WryxHub music library (liked songs + personal playlists). */
  setMusicLike: (track: JamendoTrackSnapshot, liked: boolean) => Promise<boolean>;
  createMusicPlaylist: (input: {
    name: string;
    description?: string;
  }) => Promise<string | null>;
  updateMusicPlaylist: (
    playlistId: string,
    patch: { name?: string; description?: string }
  ) => Promise<boolean>;
  deleteMusicPlaylist: (playlistId: string) => Promise<boolean>;
  addMusicPlaylistTrack: (
    playlistId: string,
    track: JamendoTrackSnapshot
  ) => Promise<boolean>;
  removeMusicPlaylistTrack: (playlistId: string, trackId: string) => Promise<boolean>;
}

export interface BackendBridge {
  /** True when a Supabase client is reachable and the bridge is live. */
  enabled: boolean;
  /** Live inbox threads, mapped to the UI shape. */
  inboxThreads?: InboxMessage[];
  /** Live public profiles keyed by user id (avatar directory). */
  userProfiles?: Record<string, UserAvatarProfile>;
  /** Signed-in user's Supabase profile and username state. */
  viewerProfile?: ViewerProfile | null;
  /** Live friends list. */
  friendList?: FriendProfile[];
  /** Live incoming and outgoing pending friend requests. */
  friendRequestsLive?: {
    incoming: FriendRequestView[];
    outgoing: FriendRequestView[];
  };
  /** Live friend suggestions. */
  friendSuggestions?: FriendProfile[];
  /** Live zone/channel messages, mapped to the UI shape. */
  chatMessages?: ChatMessage[];
  zones?: ZoneItem[];
  crews?: DiscoverCrew[];
  /** Live details for the selected crew (members, channels, permissions). */
  crewDetails?: CrewDetails | null;
  /** Pending crew invitations addressed to the signed-in user. */
  crewInvitations?: CrewInvitationView[];
  /** Live messages for the selected crew text channel. */
  crewChannelMessages?: CrewChannelMessage[];
  /** Chat lines for the call currently open in the call screen. */
  activeCallMessages?: CallChatLine[];
  /** Server-authoritative metadata for the active call. */
  activeCall?: ActiveCallInfo | null;
  /** Server-authoritative roster for the active call. */
  activeCallParticipants?: CallParticipant[];
  /** Ringing calls addressed to the signed-in user. */
  incomingCalls?: IncomingCall[];
  /** Live zone voice-channel presence. */
  voicePresence?: VoiceChannelPresence[];
  /** Watch Party state for the active call. */
  watchParty?: WatchPartyState | null;
  /** Live liked songs for the signed-in account (Supabase-backed). */
  musicLikes?: MusicLikedTrack[];
  /** Live personal playlists for the signed-in account (Supabase-backed). */
  musicPlaylists?: MusicUserPlaylist[];
  actions: BackendActions;
}

const noop = () => {};
const nullConfig = async () => null;
const noopResult = async () => false;
const noopUpload = async () => null;

const friendActionNoop = async () => ({
  status: 'unavailable',
  message: 'Friends need a live Supabase backend.',
});
const removeFriendNoop = async () => {};
const crewActionNoop = async () => ({
  ok: false,
  message: 'Crews need a live Supabase backend.',
});
const musicActionNoop = async () => false;
const musicCreatePlaylistNoop = async () => null;
/** Streams noops: typed to match each interface slot so they pass typecheck. */
const streamCreateNoop = async (
  _input: unknown,
  _caller: unknown,
): Promise<{ id: string; externalId: string; clientKey: string } | null> => null;
const streamEndNoop = async (_externalId: unknown, _caller: unknown): Promise<boolean> => false;
const streamJoinNoop = async (
  _externalId: unknown,
  _viewerName?: unknown,
  _viewerEmail?: unknown,
  _clientKey?: unknown,
): Promise<{ ok: boolean; viewerId?: string; alreadyJoined?: boolean; reason?: string }> => ({
  ok: false,
  viewerId: undefined,
  alreadyJoined: false,
});
const streamLeaveNoop = async (_externalId: string): Promise<void> => {};
const streamSignalNoop = async (
  _externalId: unknown,
  _receiverId?: unknown,
  _type?: unknown,
  _payload?: unknown,
): Promise<{ ok: boolean }> => ({ ok: false });
const streamClipNoop = async (
  _input: unknown,
  _caller: unknown,
): Promise<{ clipId: string; state: string } | null> => null;
const streamListNoop = async (): Promise<never[]> => [];
const streamGetNoop = async (_externalId: unknown, _caller: unknown): Promise<null> => null;

export const NOOP_BACKEND_ACTIONS: BackendActions = {
  ensureUser: noop,
  updatePresence: noop,
  updateAvatar: noop,
  claimUsername: friendActionNoop,
  sendFriendRequest: friendActionNoop,
  respondToFriendRequest: friendActionNoop,
  removeFriend: removeFriendNoop,
  sendInboxMessage: async () => {},
  ensureDirectThread: friendActionNoop,
  uploadInboxAttachment: noopUpload,
  editInboxMessage: noop,
  deleteInboxMessage: noop,
  markInboxRead: noop,
  setInboxMuted: noop,
  sendChatMessage: noop,
  toggleReaction: noop,
  createZone: noop,
  deleteZone: noop,
  setActiveCrew: noop,
  setActiveCrewChannel: noop,
  createCrew: crewActionNoop,
  updateCrewSettings: crewActionNoop,
  joinCrew: crewActionNoop,
  leaveCrew: crewActionNoop,
  inviteCrewMember: crewActionNoop,
  respondCrewInvitation: crewActionNoop,
  removeCrewMember: crewActionNoop,
  setCrewMemberRole: crewActionNoop,
  transferCrewOwnership: crewActionNoop,
  deleteCrew: crewActionNoop,
  createCrewChannel: crewActionNoop,
  sendCrewChannelMessage: crewActionNoop,
  heartbeatCrewPresence: noop,
  leaveCrewPresence: noop,
  startCall: noop,
  joinCall: noop,
  acceptCall: noop,
  declineCall: noop,
  leaveCall: noop,
  heartbeatCall: noop,
  endCall: noop,
  setActiveCall: noop,
  setCallMedia: noop,
  sendCallMessage: noop,
  inviteToCall: noop,
  kickFromCall: noop,
  transferCallHost: noop,
  getWebRTCConfig: nullConfig,
  joinVoiceChannel: noop,
  leaveVoiceChannel: noop,
  heartbeatVoiceChannel: noop,
  setVoiceMedia: noop,
  createWatchParty: noopResult,
  controlWatchParty: noopResult,
  endWatchParty: noopResult,
  createStream: streamCreateNoop,
  endStream: streamEndNoop,
  joinStream: streamJoinNoop,
  leaveStream: streamLeaveNoop,
  sendStreamSignal: streamSignalNoop,
  createClip: streamClipNoop,
  listLiveStreams: streamListNoop,
  getStream: streamGetNoop,
  setMusicLike: musicActionNoop,
  createMusicPlaylist: musicCreatePlaylistNoop,
  updateMusicPlaylist: musicActionNoop,
  deleteMusicPlaylist: musicActionNoop,
  addMusicPlaylistTrack: musicActionNoop,
  removeMusicPlaylistTrack: musicActionNoop,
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
