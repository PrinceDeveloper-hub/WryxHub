export type WorkspaceScreen =
  | 'dashboard'
  | 'overview'
  | 'inbox'
  | 'friends'
  | 'discover'
  | 'party'
  | 'party-room'
  | 'streams'
  | 'replay-player'
  | 'live-watch'
  | 'stream-setup'
  | 'music'
  | 'music-discover'
  | 'music-artist'
  | 'music-album'
  | 'music-library'
  | 'dev-zone'
  | 'design-zone'
  | 'video-call'
  | 'direct-call'
  | 'settings'
  | 'admin-overview'
  | 'admin-users'
  | 'admin-moderation'
  | 'admin-streams'
  | 'sign-in'
  | 'sign-up';

export type ZoneVisibility = 'public' | 'private';
export type ZoneMemberRole = 'Owner' | 'Admin' | 'Member';

export interface ZoneMember {
  id: string;
  name: string;
  email: string;
  role: ZoneMemberRole;
  avatar?: string;
  initials?: string;
  online?: boolean;
}

export interface ZoneItem {
  id: string;
  slug: string;
  name: string;
  icon: string;
  iconColorClass: string;
  onlineMembers: number;
  messageCount: number;
  description: string;
  visibility: ZoneVisibility;
  createdBy: string;
  members: ZoneMember[];
  shieldOn?: boolean;
  bitrate?: string;
  bannerImage?: string;
  archivedAt?: number;
}

export interface ChatReaction {
  id: string;
  icon: string;
  iconColorClass: string;
  count: number;
  reacted: boolean;
}

export interface MeetingCardData {
  title: string;
  schedule: string;
  description: string;
  attending: number;
}

export interface ChatReplyPreview {
  messageId: string;
  authorName: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  zoneId: string;
  channelId: string;
  authorName: string;
  authorAvatar?: string;
  authorInitials?: string;
  authorRingClass?: string;
  isApp?: boolean;
  appIcon?: string;
  timestamp: string;
  text: string;
  inlineIcon?: string;
  inlineIconColorClass?: string;
  inlineSuffix?: string;
  reactions: ChatReaction[];
  meetingCard?: MeetingCardData;
  attachmentImage?: string;
  replyTo?: ChatReplyPreview;
}

export interface InboxMember {
  /** Primary user row id; avatars resolve live from it. */
  userId?: string;
  name: string;
  /** Live-resolved avatar URL (legacy snapshot fallback only). */
  avatar?: string;
  avatarUpdatedAt?: number;
  initials?: string;
}

export interface CallParticipant {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
  initials?: string;
  /** Convex `users` id when known, for live avatar-directory sync. */
  userId?: string;
  status?: 'invited' | 'joined' | 'left' | 'declined';
  isMuted?: boolean;
  isCameraOn?: boolean;
  isScreenSharing?: boolean;
}

export type CallScope = 'direct' | 'clan' | 'party' | 'voice-channel';

export interface IncomingCall {
  clientKey: string;
  title: string;
  kind: 'voice' | 'video';
  scope: CallScope;
  startedBy: string;
  startedAt: number;
  threadId?: string;
  zoneId?: string;
}

export interface VoiceChannelPresence {
  zoneId: string;
  name: string;
  email?: string;
  avatar?: string;
  status: "joined" | "left";
  isMuted: boolean;
  isDeafened: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  callClientKey?: string;
}

export interface WatchPartyState {
  clientKey: string;
  sourceUrl: string;
  /** Server-validated embed URL; never a raw user-entered string. */
  embedUrl: string;
  sourceKind: 'youtube' | 'vimeo' | 'video';
  sourceTitle: string;
  isPlaying: boolean;
  positionSeconds: number;
  playbackRate: number;
  hostName: string;
  canControl: boolean;
  status: 'active' | 'ended';
  updatedAt: number;
}

export interface WebRTCRoomConfig {
  configured: boolean;
  roomName: string;
  iceServers: RTCIceServer[];
  startWithAudioMuted: boolean;
  startWithVideoMuted: boolean;
  kind: 'voice' | 'video';
  title: string;
  callClientKey: string;
  maxParticipants: number;
  role: 'host' | 'guest';
  /** Participant row id resolved on the server for this caller. */
  selfParticipantId?: string | null;
  reason?: string | null;
  expiresAt?: number | null;
}

export interface ActiveCallInfo {
  clientKey: string;
  title: string;
  kind: 'voice' | 'video';
  scope: CallScope;
  status: 'ringing' | 'live' | 'ended';
  role: 'host' | 'guest';
  participantStatus: 'invited' | 'joined' | 'left' | 'declined';
  startedBy: string;
  threadId?: string;
  zoneId?: string;
}

export interface InboxMessage {
  id: string;
  /** Live peer user row for direct conversations. */
  senderUserId?: string;
  senderName: string;
  senderAvatar?: string;
  senderAvatarUpdatedAt?: number;
  senderInitials?: string;
  senderRingClass?: string;
  isBot?: boolean;
  botIcon?: string;
  /** Marks a chat as a created group (clan) rather than a single user. */
  isGroup?: boolean;
  tag?: 'Party Invite' | '@Mention' | 'Direct';
  tagStyleClass?: string;
  summary: string;
  detailText: string;
  /** Author of `detailText`; defaults to `senderName` when omitted. */
  detailAuthor?: string;
  detailUserId?: string;
  detailAvatar?: string;
  detailAvatarUpdatedAt?: number;
  detailInitials?: string;
  /** Kind of the opening message; system/call rows render as pills. */
  detailKind?: InboxMessageKind;
  detailCallStatus?: InboxCallStatus;
  channelLabel: string;
  timestamp: string;
  unread: boolean;
  /** Conversation notifications are muted. */
  muted?: boolean;
  category: 'mentions' | 'invites' | 'direct';
  replies: InboxReply[];
  /** Members of a created group (clan); used for group calls. */
  members?: InboxMember[];
  /** Id and time of the opening message, so it supports the same actions. */
  detailId?: string;
  detailCreatedAt?: number;
  detailEdited?: boolean;
  detailDeleted?: boolean;
  detailReplyTo?: InboxReplyReference;
  detailAttachment?: InboxAttachment;
}

/** Message row kind; `system`/`call` rows are events, not chat. */
export type InboxMessageKind = 'text' | 'system' | 'call';
/** Lifecycle of a call-log row. */
export type InboxCallStatus = 'started' | 'ended' | 'missed';

export type InboxAttachmentKind = 'image' | 'video' | 'file' | 'audio';

/** A file, image, GIF or voice note attached to an inbox message. */
export interface InboxAttachment {
  kind: InboxAttachmentKind;
  /** Remote or object URL; Convex fills it in from the stored file. */
  url?: string;
  storageId?: string;
  name: string;
  size?: number;
  mimeType?: string;
  durationSec?: number;
}

/** What the composer hands to App when the user sends an attachment. */
export type AttachmentDraft =
  | { file: File; kind: InboxAttachmentKind; durationSec?: number }
  | { url: string; kind: InboxAttachmentKind; name: string };

export interface InboxReplyReference {
  id: string;
  author: string;
  text: string;
}

export interface InboxReply {
  id: string;
  author: string;
  text: string;
  timestamp: string;
  /** Message row kind; system/call rows render as centered pills. */
  kind?: InboxMessageKind;
  callStatus?: InboxCallStatus;
  authorUserId?: string;
  authorAvatar?: string;
  authorAvatarUpdatedAt?: number;
  authorInitials?: string;
  /** Server time of the message, used for the 5-minute edit window. */
  createdAt?: number;
  edited?: boolean;
  deleted?: boolean;
  /** The message is waiting for the server. */
  pending?: boolean;
  /** The last send failed; show a Resend action. */
  failed?: boolean;
  /** Quoted message shown above the text. */
  replyTo?: InboxReplyReference;
  /** File, image, GIF or voice note sent with this message. */
  attachment?: InboxAttachment;
}

export interface FriendSuggestion {
  id: string;
  name: string;
  handle: string;
  role: string;
  avatar?: string;
  initials?: string;
  mutualZones: number;
  online?: boolean;
}

export interface FriendRequestRecord {
  id: string;
  name: string;
  handle: string;
  sentAt: number;
}

export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export interface FriendProfile {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl?: string;
  avatarUpdatedAt?: number;
  status: PresenceStatus;
  lastSeenAt?: number;
  bio?: string;
  tag?: string;
  mutualZones: number;
  mutualCrews: number;
}

export interface FriendRequestView {
  id: string;
  direction: 'incoming' | 'outgoing';
  status: string;
  createdAt: number;
  user: FriendProfile;
}

export interface FriendActionResult {
  status: string;
  message: string;
}

export interface UserAvatarProfile {
  id: string;
  name: string;
  avatarUrl?: string;
  avatarUpdatedAt?: number;
}

export interface ViewerProfile {
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string;
  avatarUpdatedAt?: number;
  username: string;
  usernameSet: boolean;
  needsUsername: boolean;
  status: PresenceStatus;
  lastSeenAt?: number;
}

export type CrewVisibility = 'public' | 'private';
export type CrewRole = 'owner' | 'admin' | 'member';

export interface DiscoverCrew {
  id: string;
  name: string;
  category: 'esports' | 'rpg' | 'indie';
  members: number;
  online: number;
  image: string;
  joined: boolean;
  description?: string;
  featured?: boolean;
  visibility: CrewVisibility;
  maxMembers: number;
  allowMemberInvites: boolean;
  isDefault: boolean;
  ownerId?: string;
  ownerName: string;
  role: CrewRole | null;
  invited: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface CrewMemberView {
  userId: string;
  name: string;
  username?: string;
  avatarUrl?: string;
  avatarUpdatedAt?: number;
  role: CrewRole;
  joinedAt: number;
  online: boolean;
  isSelf?: boolean;
}

export interface CrewChannelView {
  id: string;
  name: string;
  type: 'text' | 'voice';
  createdById: string;
  createdByName: string;
  createdAt: number;
}

export interface CrewInvitationView {
  id: string;
  crewId: string;
  crewName: string;
  crewDescription?: string;
  visibility: CrewVisibility;
  inviterName: string;
  expiresAt: number;
  createdAt: number;
}

export interface CrewPendingInvitation {
  id: string;
  invitee: {
    userId: string;
    name: string;
    username?: string;
  };
  status: string;
  expiresAt: number;
}

export interface CrewDetails {
  crew: DiscoverCrew;
  members: CrewMemberView[];
  channels: CrewChannelView[];
  pendingInvitations: CrewPendingInvitation[];
  canManage: boolean;
  canInvite: boolean;
  canLeave: boolean;
  canDelete: boolean;
  canTransfer: boolean;
  isOwner: boolean;
}

export interface CrewChannelMessage {
  id: string;
  channelId: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  text: string;
  createdAt: number;
}

export interface CrewActionResult {
  ok: boolean;
  message: string;
  crewId?: string;
  externalId?: string;
  channelId?: string;
  invitationId?: string;
}

export interface CreatorProfile {
  id: string;
  name: string;
  role: string;
  avatar?: string;
  initials?: string;
  following: boolean;
}

export interface ReplayTimestampNote {
  id: string;
  authorName: string;
  authorAvatar?: string;
  authorInitials?: string;
  timestampSec: number;
  timestampLabel: string;
  text: string;
  highlight?: boolean;
}

export interface ReplayMoment {
  label: string;
  timeSec: number;
  timeLabel: string;
}

export interface ReplayClip {
  id: string;
  title: string;
  authorName: string;
  authorAvatar?: string;
  authorInitials?: string;
  category: 'highlight' | 'replay';
  badgeLabel: string;
  badgeStyleClass: string;
  durationSec: number;
  durationLabel: string;
  views: number;
  viewsLabel: string;
  ageLabel: string;
  zoneName: string;
  thumbnail: string;
  fires: number;
  fired: boolean;
  saved: boolean;
  status?: 'live' | 'queued' | 'saved' | 'idle';
  moments: ReplayMoment[];
  notes: ReplayTimestampNote[];
}

export interface AdminUser {
  id: string;
  name: string;
  handle: string;
  avatar?: string;
  initials?: string;
  role: 'Super Admin' | 'Moderator' | 'Creator' | 'Member';
  zonesCount: number;
  status: 'Active' | 'Timed Out' | 'Suspended';
  permissions: {
    manageLiveStreams: boolean;
    timeoutMuteUsers: boolean;
    approveNewZones: boolean;
  };
}

export interface SafetyQueueItem {
  id: string;
  kind: 'report' | 'request';
  title: string;
  description: string;
  timestamp: string;
  primaryLabel: string;
  secondaryLabel: string;
}

export interface ModerationReport {
  id: string;
  title: string;
  meta: string;
  primaryLabel: string;
  secondaryLabel: string;
  primaryVariant: 'danger' | 'primary';
  resolved?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  event: string;
  region: string;
}

export interface ActiveStreamRelay {
  id: string;
  externalId?: string;
  title: string;
  host: string;
  specs: string;
  viewers: number;
  active: boolean;
  thumbnail?: string;
}

export interface UserSettings {
  displayName: string;
  handle: string;
  status: 'Online · Ready' | 'In Call · Sharing' | 'Away · AFK' | 'Do Not Disturb';
  replayBuffer60fps: boolean;
  aiNoiseSuppression: boolean;
  antiRaidLockdown: boolean;
  phishingScanner: boolean;
  chatSlowMode: boolean;
  avatarUrl?: string;
}

export interface CustomImageSlots {
  partyCard: string;
  featuredStream: string;
  screenShare: string;
  authHero: string;
}

export type MusicVibe = 'lofi' | 'synthwave' | 'raid' | 'ambient';
export type MusicRepeatMode = 'off' | 'all' | 'one';
export type MusicEqPreset = 'flat' | 'bass' | 'vocal' | 'lofi';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  vibe: MusicVibe;
  bpm: number;
  durationSec: number;
  coverImage: string;
  liked: boolean;
  addedBy: string;
  synthProfile: 'midnight-lofi' | 'neon-synth' | 'raid-pulse' | 'orbital-chill' | 'cyber-drift' | 'starlight-study';
  audioUrl?: string;
  isCustom?: boolean;
  /** Where the track came from; Jamendo tracks stream from Jamendo's host. */
  source?: 'builtin' | 'custom' | 'jamendo';
  /** Creative Commons Non-Commercial flag for Jamendo tracks. */
  nonCommercial?: boolean;
  /** Jamendo artist / album ids so likes + playlists can link back to pages. */
  artistId?: string | null;
  albumId?: string | null;
  /** Creative Commons licence URL reported by Jamendo. */
  licenseCcurl?: string | null;
}

/** Payload accepted by the Music view's "add track" flow (upload, URL, Jamendo). */
export interface MusicTrackAddPayload {
  /** Stable id to reuse when the same catalogue track is added again. */
  id?: string;
  title: string;
  artist: string;
  vibe: MusicVibe;
  audioUrl?: string;
  durationSec?: number;
  album?: string;
  coverImage?: string;
  source?: 'custom' | 'jamendo';
  nonCommercial?: boolean;
  artistId?: string | null;
  albumId?: string | null;
  licenseCcurl?: string | null;
}

export interface MusicListener {
  id: string;
  name: string;
  role: string;
  avatar?: string;
  initials?: string;
  synced: boolean;
}
