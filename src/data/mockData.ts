import {
  ActiveStreamRelay,
  AdminUser,
  AuditLogEntry,
  ChatMessage,
  CreatorProfile,
  FriendSuggestion,
  InboxMessage,
  ModerationReport,
  MusicListener,
  MusicTrack,
  ReplayClip,
  SafetyQueueItem,
  UserSettings,
  ZoneItem,
} from '../types';

export const IMAGES = {
  avatarDefault: '/src/assets/images/avatar_default_1797180577913.jpg',
  avatarSecondary: '/src/assets/images/avatar_secondary_1797180576364.jpg',
  avatarTertiary: '/src/assets/images/avatar_tertiary_1797180578482.jpg',
  avatarQuaternary: '/src/assets/images/avatar_quaternary_1797180616437.jpg',
  hashtag3d: '/src/assets/images/banner_hashtag_3d_1797180578308.jpg',
  parties3d: '/src/assets/images/banner_party_3d_1797180579453.jpg',
  streamFeaturedCyber: '/src/assets/images/banner_cyber_arena_1797180594920.jpg',
  replayFpsClutch: '/src/assets/images/banner_fps_clutch_1797180595138.jpg',
  replayRpgRaid: '/src/assets/images/banner_citadel_raid_1797180597272.jpg',
  replayRacingDrift: '/src/assets/images/banner_zerog_circuit_1797180596816.jpg',
  replayStrategyMatch: '/src/assets/images/banner_tactical_grid_1797180612912.jpg',
  screenSharePreview: '/src/assets/images/banner_level_editor_1797180595465.jpg',
  authHero3d: '/src/assets/images/banner_auth_hero_1797180595547.jpg',
  musicCoverLofi: '/src/assets/images/music_cover_lofi_1797181213579.jpg',
  musicCoverSynthwave: '/src/assets/images/music_cover_synthwave_1797181215138.jpg',
  musicCoverRaid: '/src/assets/images/music_cover_raid_1797181212956.jpg',
  musicCoverAmbient: '/src/assets/images/music_cover_ambient_1797181214662.jpg',
};

export const INITIAL_ZONES: ZoneItem[] = [
  {
    id: 'general',
    slug: 'general',
    name: 'General',
    icon: 'tag',
    iconColorClass: 'text-dark-secondary',
    onlineMembers: 0,
    messageCount: 0,
    description: 'This is your space to chat, share ideas and stay connected with your team.',
    visibility: 'public',
    createdBy: '',
    members: [],
    shieldOn: true,
    bitrate: '128kbps',
  },
  {
    id: 'dev',
    slug: 'dev',
    name: 'Dev',
    icon: 'code',
    iconColorClass: 'text-dark-secondary',
    onlineMembers: 0,
    messageCount: 0,
    description: 'HUD telemetry reviews, shader commits, and low-latency WebRTC relay debugging.',
    visibility: 'public',
    createdBy: '',
    members: [],
    shieldOn: true,
    bitrate: '128kbps',
  },
  {
    id: 'gaming',
    slug: 'gaming',
    name: 'Gaming',
    icon: 'sports_esports',
    iconColorClass: 'text-dark-primary',
    onlineMembers: 0,
    messageCount: 0,
    description: 'Ranked scrims, 60fps VODs, boss raid signups, and live party voice rooms.',
    visibility: 'public',
    createdBy: '',
    members: [],
    shieldOn: true,
    bitrate: '1080p 60fps',
  },
  {
    id: 'design',
    slug: 'design',
    name: 'Design',
    icon: 'palette',
    iconColorClass: 'text-dark-secondary',
    onlineMembers: 0,
    messageCount: 0,
    description: 'Claymorphic UI prototypes, 3D dioramas, and tournament bracket graphics.',
    visibility: 'public',
    createdBy: '',
    members: [],
    shieldOn: true,
    bitrate: '128kbps',
  },
  {
    id: 'study',
    slug: 'study',
    name: 'Study',
    icon: 'menu_book',
    iconColorClass: 'text-dark-tertiary',
    onlineMembers: 0,
    messageCount: 0,
    description: 'Focus sprints, VOD strategy breakdowns, and collaborative notes.',
    visibility: 'public',
    createdBy: '',
    members: [],
    shieldOn: true,
    bitrate: '96kbps',
  },
  {
    id: 'friends',
    slug: 'friends',
    name: 'Friends',
    icon: 'group',
    iconColorClass: 'text-dark-primary',
    onlineMembers: 0,
    messageCount: 0,
    description: 'Late-night chill hangouts, co-op lobbies, and highlight sharing.',
    visibility: 'public',
    createdBy: '',
    members: [],
    shieldOn: true,
    bitrate: '128kbps',
  },
  {
    id: 'creative',
    slug: 'creative',
    name: 'Creative',
    icon: 'auto_awesome',
    iconColorClass: 'text-dark-secondary',
    onlineMembers: 0,
    messageCount: 0,
    description: 'Soundtracks, stream overlays, and 3D level editor showcases.',
    visibility: 'public',
    createdBy: '',
    members: [],
    shieldOn: true,
    bitrate: '192kbps',
  },
];

export const CHANNEL_SHORTCUTS = [
  { id: 'general', label: 'General', icon: 'tag', iconColor: 'text-dark-on-primary-container' },
  { id: 'youtube', label: 'YouTube', icon: 'play_circle', iconColor: 'text-dark-error' },
  { id: 'discord', label: 'Discord', icon: 'headset_mic', iconColor: 'text-dark-primary' },
  { id: 'whatsapp', label: 'WhatsApp', icon: 'chat', iconColor: 'text-online' },
  { id: 'telegram', label: 'Telegram', icon: 'send', iconColor: 'text-dark-secondary' },
  { id: 'x', label: 'X', icon: 'alternate_email', iconColor: 'text-dark-on-surface' },
];

export const INITIAL_MESSAGES: ChatMessage[] = [];
export const INITIAL_INBOX: InboxMessage[] = [];

export const INITIAL_CREATORS: CreatorProfile[] = [];
export const INITIAL_FRIEND_SUGGESTIONS: FriendSuggestion[] = [];

export const INITIAL_REPLAYS: ReplayClip[] = [];

export const INITIAL_ADMIN_USERS: AdminUser[] = [];
export const INITIAL_SAFETY_QUEUE: SafetyQueueItem[] = [];
export const INITIAL_MOD_REPORTS: ModerationReport[] = [];
export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [];
export const INITIAL_RELAYS: ActiveStreamRelay[] = [];

export const INITIAL_SETTINGS: UserSettings = {
  displayName: 'New member',
  handle: '@member',
  status: 'Online · Ready',
  replayBuffer60fps: true,
  aiNoiseSuppression: true,
  antiRaidLockdown: true,
  phishingScanner: true,
  chatSlowMode: false,
};

export const INITIAL_MUSIC_TRACKS: MusicTrack[] = [];

export const INITIAL_MUSIC_LISTENERS: MusicListener[] = [];
