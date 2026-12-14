export type WorkspaceScreen =
  | 'dashboard'
  | 'overview'
  | 'inbox'
  | 'discover'
  | 'crew'
  | 'streams'
  | 'replay-player'
  | 'music'
  | 'dev-zone'
  | 'video-call'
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
  name: string;
  avatar?: string;
  initials?: string;
}

export interface CallParticipant {
  id: string;
  name: string;
  avatar?: string;
  initials?: string;
}

export interface InboxMessage {
  id: string;
  senderName: string;
  senderAvatar?: string;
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
  detailAvatar?: string;
  detailInitials?: string;
  channelLabel: string;
  timestamp: string;
  unread: boolean;
  /** Conversation notifications are muted. */
  muted?: boolean;
  category: 'mentions' | 'invites' | 'direct';
  replies: { id: string; author: string; text: string; timestamp: string; authorAvatar?: string; authorInitials?: string }[];
  /** Members of a created group (clan); used for group calls. */
  members?: InboxMember[];
}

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
  title: string;
  host: string;
  specs: string;
  viewers: number;
  active: boolean;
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
}

export interface MusicListener {
  id: string;
  name: string;
  role: string;
  avatar?: string;
  initials?: string;
  synced: boolean;
}
