import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  IMAGES,
  INITIAL_CREATORS,
  INITIAL_MUSIC_TRACKS,
  INITIAL_RELAYS,
  INITIAL_REPLAYS,
  INITIAL_SETTINGS,
  INITIAL_ZONES,
} from './data/mockData';
import {
  ActiveStreamRelay,
  AdminUser,
  AttachmentDraft,
  AuditLogEntry,
  CallParticipant,
  ChatMessage,
  CreatorProfile,
  CustomImageSlots,
  DiscoverCrew,
  FriendActionResult,
  FriendProfile,
  FriendRequestView,
  IncomingCall,
  InboxMessage,
  ModerationReport,
  MusicEqPreset,
  MusicRepeatMode,
  MusicTrack,
  MusicTrackAddPayload,
  MusicVibe,
  ReplayClip,
  SafetyQueueItem,
  UserAvatarProfile,
  UserSettings,
  WebRTCRoomConfig,
  WorkspaceScreen,
  ZoneItem,
  ZoneVisibility,
} from './types';
import {
  countUnreadInbox,
  removeZoneSafely,
  toggleMessageReaction,
} from './utils/workspaceLogic';
import {
  canManageZone,
  createZone,
  validateZoneName,
  zoneActivityMessage,
} from './utils/zoneLogic';
import { resolveCustomImage } from './utils/imageLogic';
import {
  createCustomTrack,
  cycleRepeatMode,
  getNextTrackId,
  getPreviousTrackAction,
  musicTrackFromSnapshot,
  moveQueueTrack,
  playNextTrack,
  removeQueueTrack,
  snapshotMusicTrack,
  toggleQueueTrack,
} from './utils/musicLogic';
import { wryxMusicEngine } from './utils/musicEngine';
import {
  displayFromJamendo,
  displayFromSnapshot,
  snapshotFromDisplay,
  type DisplayMusicTrack,
} from './components/music/DiscoveryTrackList';
import { PlaylistPickerModal } from './components/music/PlaylistPickerModal';
import type { JamendoTrack, JamendoTrackSnapshot } from '../shared/jamendo';
import { jamendoApi } from './api/jamendo';
import {
  UNKNOWN_ACCOUNT,
  accountHandle,
  dropLegacyWorkspace,
  workspaceStorageKey,
  type AccountSeed,
} from './utils/workspaceStorage';
import { ownDefaultZones } from './utils/freshWorkspace';
import { nextWebRTCConfigRetryDelay, primeCallAudio } from './utils/callMedia';
import { PARTY_PRESENCE_HEARTBEAT_MS } from '../shared/partyRules';
import { cleanUsername, isUserOnline } from './utils/username';
import { useBackend, type MusicLikedTrack, type MusicUserPlaylist } from './lib/backend';
import { requestLiveRefresh } from './lib/supabase/live';
import { useAuth } from './lib/auth';
import {
  CreateZoneModal,
  CreateZonePayload,
  InfoActionModal,
  ManageZonesModal,
} from './components/Modals';
import { CreatePartyModal } from './components/party/PartyModals';
import { PartyOverlay } from './components/party/PartyOverlay';
import { CreateCrewModal } from './components/CrewModals';
import {
  createPartyAction,
  endPartyAction,
  heartbeatPartyAction,
  leavePartyAction,
  type PartyActor,
} from './lib/party';
import { ImagePickerModal, ImagePickerRequest } from './components/ImagePickerModal';
import { Icon } from './components/Icon';
import { AvatarDirectoryProvider } from './components/UserAvatar';
import { AppShell } from './layouts/AppShell';
import { ScreenErrorBoundary } from './components/ScreenErrorBoundary';
import { IncomingCallPopup } from './components/calling/IncomingCallPopup';
import {
  IncomingMessageToast,
  type IncomingMessageToastData,
} from './components/IncomingMessageToast';
import { useCallEngine } from './components/calling/CallEngineProvider';
import { UsernameOnboardingModal } from './components/UsernameOnboardingModal';
import { resolveRoute, screenPath, zonePath } from './routes/paths';

// Each screen is its own chunk, so a heavy module (WryxOS in the Dev Zone, the
// Music engine, the call stage, the AI Tutor) only loads on its own route.
const DashboardView = lazy(() =>
  import('./views/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const StudyZoneView = lazy(() =>
  import('./views/StudyZoneView').then((m) => ({ default: m.StudyZoneView }))
);
const OverviewView = lazy(() =>
  import('./views/OverviewView').then((m) => ({ default: m.OverviewView }))
);
const InboxView = lazy(() => import('./views/InboxView').then((m) => ({ default: m.InboxView })));
const DiscoverView = lazy(() =>
  import('./views/DiscoverView').then((m) => ({ default: m.DiscoverView }))
);
const PartyHubView = lazy(() =>
  import('./views/PartyHubView').then((m) => ({ default: m.PartyHubView }))
);
const PartyRoomView = lazy(() =>
  import('./views/PartyRoomView').then((m) => ({ default: m.PartyRoomView }))
);
const FriendsView = lazy(() =>
  import('./views/FriendsView').then((m) => ({ default: m.FriendsView }))
);
const StreamsLibraryView = lazy(() =>
  import('./views/StreamsLibraryView').then((m) => ({ default: m.StreamsLibraryView }))
);
const ReplayPlayerView = lazy(() =>
  import('./views/ReplayPlayerView').then((m) => ({ default: m.ReplayPlayerView }))
);
const VideoCallView = lazy(() =>
  import('./views/VideoCallView').then((m) => ({ default: m.VideoCallView }))
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const AdminViews = lazy(() =>
  import('./views/AdminViews').then((m) => ({ default: m.AdminViews }))
);
const MusicView = lazy(() => import('./views/MusicView').then((m) => ({ default: m.MusicView })));
const MusicDiscoveryView = lazy(() =>
  import('./views/MusicDiscoveryView').then((m) => ({ default: m.MusicDiscoveryView }))
);
const DevZoneView = lazy(() =>
  import('./views/DevZoneView').then((m) => ({ default: m.DevZoneView }))
);
const DesignZoneView = lazy(() =>
  import('./views/DesignZoneView').then((m) => ({ default: m.DesignZoneView }))
);
const DirectCallView = lazy(() =>
  import('./views/DirectCallView').then((m) => ({ default: m.DirectCallView }))
);

function ScreenLoading() {
  return (
    <div className="lg:col-span-2 min-w-0 flex items-center justify-center rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl">
      <span className="animate-spin rounded-full h-7 w-7 border-b-2 border-dark-primary" />
    </div>
  );
}

const VIBE_DEFAULT_COVERS: Record<MusicVibe, string> = {
  lofi: IMAGES.musicCoverLofi,
  synthwave: IMAGES.musicCoverSynthwave,
  raid: IMAGES.musicCoverRaid,
  ambient: IMAGES.musicCoverAmbient,
};

function mergeTracksById(tracks: MusicTrack[], incoming: MusicTrack): MusicTrack[] {
  return tracks.some((track) => track.id === incoming.id)
    ? tracks.map((track) => (track.id === incoming.id ? incoming : track))
    : [incoming, ...tracks];
}

const DEFAULT_CUSTOM_IMAGES: CustomImageSlots = {
  partyCard: IMAGES.parties3d,
  featuredStream: IMAGES.streamFeaturedCyber,
  screenShare: IMAGES.screenSharePreview,
  authHero: IMAGES.authHero3d,
};

interface PersistedState {
  activeScreen: WorkspaceScreen;
  activeZoneId: string;
  activeReplayId: string;
  activeCallRoom: string;
  activeCallKind: 'voice' | 'video';
  activeCallParticipants: CallParticipant[];
  activeCallKey: string;
  /** Party whose media session is live; drives the floating party overlay. */
  activePartyExternalId: string;
  zones: ZoneItem[];
  messages: ChatMessage[];
  inbox: InboxMessage[];
  crews: DiscoverCrew[];
  creators: CreatorProfile[];
  replays: ReplayClip[];
  adminUsers: AdminUser[];
  safetyQueue: SafetyQueueItem[];
  modReports: ModerationReport[];
  auditLogs: AuditLogEntry[];
  relays: ActiveStreamRelay[];
  settings: UserSettings;
  customImages: CustomImageSlots;
  notificationCount: number;
  musicTracks: MusicTrack[];
  activeTrackId: string;
  musicQueueIds: string[];
  musicShuffle: boolean;
  musicRepeat: MusicRepeatMode;
  musicVolume: number;
  musicEq: MusicEqPreset;
  musicSquadSync: boolean;
  /** Local fallback library, used when Convex is not configured. */
  musicLibraryLikes: MusicLikedTrack[];
  musicLibraryPlaylists: MusicUserPlaylist[];
}

function sanitizePersistedTracks(tracks?: MusicTrack[]): MusicTrack[] {
  if (!tracks?.length) return INITIAL_MUSIC_TRACKS;
  return tracks.map((t) =>
    t.audioUrl?.startsWith('blob:') ? { ...t, audioUrl: undefined } : t
  );
}

/**
 * A brand-new account's workspace: its own profile, the default channel catalog
 * owned by it, and no history. Nothing from a previous account (or from the
 * demo cast) carries over — no messages, no DMs, no notifications, no
 * moderation trails. Discovery content (creators, crews, replays, music) stays,
 * because that is app content rather than account data.
 */
function createFreshState(account: AccountSeed): PersistedState {
  const displayName =
    account.name?.trim() || account.email?.split('@')[0]?.trim() || 'New member';
  const zones = ownDefaultZones(INITIAL_ZONES, {
    id: account.id,
    name: displayName,
    email: account.email,
  });

  return {
    activeScreen: 'dashboard',
    activeZoneId: zones[0]?.id ?? 'general',
    activeReplayId: 'rep-1',
    activeCallRoom: 'General · Arena Sync',
    activeCallKind: 'video',
    activeCallParticipants: [],
    activeCallKey: '',
    activePartyExternalId: '',
    zones,
    messages: [],
    inbox: [],
    crews: [],
    creators: INITIAL_CREATORS,
    replays: INITIAL_REPLAYS,
    adminUsers: [],
    safetyQueue: [],
    modReports: [],
    auditLogs: [],
    relays: INITIAL_RELAYS,
          settings: {
        ...INITIAL_SETTINGS,
        displayName,
        handle: account.username
          ? `@${account.username.replace(/^@+/, '').toLowerCase()}`
          : accountHandle(account.email),
      },
    customImages: DEFAULT_CUSTOM_IMAGES,
    notificationCount: 0,
    musicTracks: INITIAL_MUSIC_TRACKS,
    // The seeded catalog is empty since music moved to Jamendo live discovery,
    // so there may be no first track to point at.
    activeTrackId: INITIAL_MUSIC_TRACKS[0]?.id ?? '',
    musicQueueIds: [],
    musicShuffle: false,
    musicRepeat: 'all',
    musicVolume: 0.72,
    musicEq: 'flat',
    musicSquadSync: true,
    musicLibraryLikes: [],
    musicLibraryPlaylists: [],
  };
}

function loadInitialState(account: AccountSeed = UNKNOWN_ACCOUNT): PersistedState {
  dropLegacyWorkspace();
  try {
    const raw = window.localStorage.getItem(workspaceStorageKey(account.id));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const loadedTracks = sanitizePersistedTracks(parsed.musicTracks);
      const validActiveTrackId = loadedTracks.some((t) => t.id === parsed.activeTrackId)
        ? (parsed.activeTrackId as string)
        : (loadedTracks[0]?.id ?? '');
      return {
        activeScreen: parsed.activeScreen || 'dashboard',
        activeZoneId: parsed.activeZoneId || 'general',
        activeReplayId: parsed.activeReplayId || 'rep-1',
        activeCallRoom: parsed.activeCallRoom || 'General · Arena Sync',
        activeCallKind: parsed.activeCallKind === 'voice' ? 'voice' : 'video',
        activeCallParticipants: Array.isArray(parsed.activeCallParticipants)
          ? parsed.activeCallParticipants
          : [],
        activeCallKey: parsed.activeCallKey || '',
        activePartyExternalId: parsed.activePartyExternalId || '',
        zones: Array.isArray(parsed.zones) ? parsed.zones : INITIAL_ZONES,
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        // Empty is a valid saved value: a fresh account has no conversations yet.
        inbox: Array.isArray(parsed.inbox) ? parsed.inbox : [],
        // Crews are always read live from Convex; localStorage is never the
        // source of truth for membership, ownership, settings or presence.
        crews: [],
        creators: Array.isArray(parsed.creators) ? parsed.creators : INITIAL_CREATORS,
        replays: Array.isArray(parsed.replays) ? parsed.replays : INITIAL_REPLAYS,
        adminUsers: Array.isArray(parsed.adminUsers) ? parsed.adminUsers : [],
        safetyQueue: Array.isArray(parsed.safetyQueue) ? parsed.safetyQueue : [],
        modReports: Array.isArray(parsed.modReports) ? parsed.modReports : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        relays: Array.isArray(parsed.relays) ? parsed.relays : INITIAL_RELAYS,
        settings: parsed.settings ? { ...INITIAL_SETTINGS, ...parsed.settings } : INITIAL_SETTINGS,
        customImages: parsed.customImages
          ? { ...DEFAULT_CUSTOM_IMAGES, ...parsed.customImages }
          : DEFAULT_CUSTOM_IMAGES,
        notificationCount:
          typeof parsed.notificationCount === 'number' ? parsed.notificationCount : 0,
        musicTracks: loadedTracks,
        activeTrackId: validActiveTrackId,
        musicQueueIds: Array.isArray(parsed.musicQueueIds) ? parsed.musicQueueIds : [],
        musicShuffle: Boolean(parsed.musicShuffle),
        musicRepeat:
          parsed.musicRepeat === 'all' || parsed.musicRepeat === 'one'
            ? parsed.musicRepeat
            : 'off',
        musicVolume:
          typeof parsed.musicVolume === 'number'
            ? Math.max(0, Math.min(1, parsed.musicVolume))
            : 0.72,
        musicEq:
          parsed.musicEq === 'bass' ||
          parsed.musicEq === 'vocal' ||
          parsed.musicEq === 'lofi'
            ? parsed.musicEq
            : 'flat',
        musicSquadSync: parsed.musicSquadSync !== false,
        musicLibraryLikes: Array.isArray(parsed.musicLibraryLikes)
          ? parsed.musicLibraryLikes
          : [],
        musicLibraryPlaylists: Array.isArray(parsed.musicLibraryPlaylists)
          ? parsed.musicLibraryPlaylists
          : [],
      };
    }
  } catch {
    // Fallback to defaults if storage is unavailable
  }
  return createFreshState(account);
}

export function App() {
  const { user, signOut, setUsername } = useAuth();
  const accountId = user?.id ?? UNKNOWN_ACCOUNT.id;
  const accountName = user?.name ?? '';
  const accountEmail = user?.email ?? '';
  const accountUsername = user?.username ?? '';
  const hasAccountUsername = Boolean(cleanUsername(accountUsername));
  const [claimedUsername, setClaimedUsername] = useState('');
  const [state, setState] = useState<PersistedState>(() =>
    loadInitialState({ id: accountId, name: accountName, email: accountEmail, username: accountUsername })
  );
  const location = useLocation();
  const navigateUrl = useNavigate();
  const callEngine = useCallEngine();
  const pathname = location.pathname;
  const [searchQuery, setSearchQuery] = useState('');
  const [inboxFocus, setInboxFocus] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileZonesOpen, setMobileZonesOpen] = useState(false);
  const [modal, setModal] = useState<
    null | 'create-zone' | 'manage-zones' | 'create-party' | 'meeting-details' | 'create-crew'
  >(null);
  const [imagePicker, setImagePicker] = useState<ImagePickerRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [friendBanner, setFriendBanner] = useState<FriendRequestView | null>(null);
  const seenIncomingRef = useRef<Set<string> | null>(null);
  const [incomingMsgToast, setIncomingMsgToast] = useState<IncomingMessageToastData | null>(null);
  const seenLatestInboxMsgRef = useRef<Map<string, string> | null>(null);
  const activeInboxThreadIdRef = useRef<string | null>(null);

  // Runtime music playback state (always starts paused to respect browser autoplay policies)
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [musicTimeSec, setMusicTimeSec] = useState(0);
  const [musicMuted, setMusicMuted] = useState(false);
  const [activeArtistId, setActiveArtistId] = useState<string | undefined>(undefined);
  const [activeAlbumId, setActiveAlbumId] = useState<string | undefined>(undefined);
  const [playlistPickerTrack, setPlaylistPickerTrack] =
    useState<JamendoTrackSnapshot | null>(null);

  // Live Convex bridge (disabled when VITE_CONVEX_URL is not configured).
  const backend = useBackend();
  const currentUserEmail = user?.email ?? null;

  // Signing in as a different account in the same tab must not carry state over.
  // (Sign-out reloads the page, so this only covers an in-place account swap.)
  const loadedAccountRef = useRef(accountId);
  const skipPersistRef = useRef(false);
  useEffect(() => {
    setClaimedUsername('');
  }, [accountId]);
  useEffect(() => {
    if (loadedAccountRef.current === accountId) return;
    loadedAccountRef.current = accountId;
    skipPersistRef.current = true;
    setState(
      loadInitialState({ id: accountId, name: accountName, email: accountEmail, username: accountUsername })
    );
  }, [accountId, accountName, accountEmail, accountUsername]);
  const backendInbox = backend.inboxThreads?.length ? backend.inboxThreads : undefined;
  const incomingFriendRequests = backend.friendRequestsLive?.incoming ?? [];
  const incomingRequestSignature = incomingFriendRequests.map((request) => request.id).join('|');

  // Register the signed-in user in Convex and keep presence fresh every 25s.
  useEffect(() => {
    if (!backend.enabled || !user?.email) return;
    backend.actions.ensureUser({
      name: state.settings.displayName || user.name,
      email: user.email,
      username: accountUsername || undefined,
      avatarUrl: state.settings.avatarUrl,
      ownerKey: accountId,
    });
    const beat = (status: 'online' | 'idle' | 'offline') => backend.actions.updatePresence(status);
    const markOnline = () => beat('online');
    const markIdle = () => beat('idle');
    const markOffline = () => beat('offline');
    const onVisibility = () => {
      beat(document.visibilityState === 'hidden' ? 'idle' : 'online');
    };
    markOnline();
    const timer = window.setInterval(markOnline, 25_000);
    window.addEventListener('focus', markOnline);
    window.addEventListener('blur', markIdle);
    window.addEventListener('beforeunload', markOffline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', markOnline);
      window.removeEventListener('blur', markIdle);
      window.removeEventListener('beforeunload', markOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    backend.enabled,
    accountId,
    accountUsername,
    user?.email,
    user?.name,
    state.settings.displayName,
    state.settings.avatarUrl,
  ]);

  // Keep the local profile handle in sync with the claimed Convex username.
  useEffect(() => {
    if (!backend.enabled) return;
    const profile = backend.viewerProfile;
    if (!profile?.username) return;
    setState((prev) => {
      const nextHandle = `@${profile.username.toLowerCase()}`;
      if (prev.settings.handle === nextHandle) return prev;
      return {
        ...prev,
        settings: { ...prev.settings, handle: nextHandle },
      };
    });
  }, [backend.enabled, backend.viewerProfile?.username]);

  // If the primary profile avatar changes elsewhere (another device/tab), pull
  // it into local settings so the viewer's own avatar stays consistent too.
  useEffect(() => {
    if (!backend.enabled) return;
    const remoteAvatar = backend.viewerProfile?.avatarUrl;
    if (!remoteAvatar) return;
    setState((prev) => {
      if (prev.settings.avatarUrl === remoteAvatar) return prev;
      return {
        ...prev,
        settings: { ...prev.settings, avatarUrl: remoteAvatar },
      };
    });
  }, [backend.enabled, backend.viewerProfile?.avatarUrl]);

  // Show a real-time banner when a new friend request arrives.
  useEffect(() => {
    const seen = seenIncomingRef.current;
    if (!seen) {
      seenIncomingRef.current = new Set(incomingFriendRequests.map((request) => request.id));
      return;
    }
    const fresh = incomingFriendRequests.find((request) => !seen.has(request.id));
    seenIncomingRef.current = new Set(incomingFriendRequests.map((request) => request.id));
    if (!fresh) return;
    setFriendBanner(fresh);
    const timer = window.setTimeout(() => {
      setFriendBanner((current) => (current?.id === fresh.id ? null : current));
    }, 10_000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingRequestSignature]);

  // Show a global toast whenever a new DM arrives from another user outside the active thread.
  const allInboxThreads = backendInbox ?? state.inbox;
  const latestInboxSnapshotKey = allInboxThreads
    .map((thread) => {
      const lastReply = thread.replies[thread.replies.length - 1];
      const latestId = lastReply?.id ?? thread.detailId ?? `${thread.id}-base`;
      return `${thread.id}:${latestId}:${thread.replies.length}`;
    })
    .join('|');

  useEffect(() => {
    if (backend.enabled && backendInbox === undefined) return;
    const nextMap = new Map<string, string>();
    const candidates: IncomingMessageToastData[] = [];
    const viewerName = state.settings.displayName.trim().toLocaleLowerCase();

    for (const thread of allInboxThreads) {
      const lastReply = thread.replies[thread.replies.length - 1];
      const latestId = lastReply?.id ?? thread.detailId ?? `${thread.id}-base`;
      nextMap.set(thread.id, latestId);

      const prevSeen = seenLatestInboxMsgRef.current;
      if (!prevSeen) continue;
      if (prevSeen.get(thread.id) === latestId) continue;
      if (thread.muted) continue;

      const kind = lastReply?.kind ?? thread.detailKind;
      const author = (lastReply?.author ?? thread.detailAuthor ?? thread.senderName).trim();
      const authorLower = author.toLocaleLowerCase();
      if (kind === 'call' || kind === 'system' || authorLower === 'system') continue;

      const authorUserId = lastReply?.authorUserId ?? thread.detailUserId ?? thread.senderUserId;
      const isSelf =
        (currentUserId && authorUserId && authorUserId === currentUserId) ||
        (viewerName && authorLower === viewerName);
      if (isSelf) continue;

      // Suppress only when the user already has that exact DM open in /inbox.
      if (
        state.activeScreen === 'inbox' &&
        activeInboxThreadIdRef.current === thread.id
      ) {
        continue;
      }

      const rawText = lastReply?.text ?? thread.detailText ?? thread.summary ?? '';
      const hasAttachment = Boolean(lastReply?.attachment ?? thread.detailAttachment);
      const preview = rawText.trim() || (hasAttachment ? 'Sent an attachment' : 'New message');
      const matchedFriend = (backend.friendList ?? []).find(
        (friend) =>
          (thread.senderUserId && friend.id === thread.senderUserId) ||
          friend.name.trim().toLocaleLowerCase() === thread.senderName.trim().toLocaleLowerCase()
      );

      candidates.push({
        id: `${thread.id}:${latestId}`,
        threadId: thread.id,
        senderUserId: authorUserId ?? thread.senderUserId,
        senderName: thread.senderName,
        senderAvatar: lastReply?.authorAvatar ?? thread.senderAvatar,
        senderAvatarUpdatedAt:
          lastReply?.authorAvatarUpdatedAt ?? thread.senderAvatarUpdatedAt,
        senderInitials: lastReply?.authorInitials ?? thread.senderInitials,
        preview,
        timestamp: lastReply?.timestamp ?? thread.timestamp,
        isOnline: matchedFriend ? isUserOnline(matchedFriend) : false,
      });
    }

    seenLatestInboxMsgRef.current = nextMap;
    if (candidates.length > 0) {
      setIncomingMsgToast(candidates[candidates.length - 1]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestInboxSnapshotKey]);

  // Signatures keep the hydration effects from re-running on every render while
  // still reacting to real changes streamed from Convex.
  const inboxSignature =
    backend.inboxThreads
      ?.map(
        (thread) =>
          `${thread.id}:${thread.replies.length}:${thread.summary}:${thread.unread ? 1 : 0}:${
            thread.senderUserId ?? ''
          }:${thread.senderAvatar ?? ''}:${thread.senderAvatarUpdatedAt ?? ''}:${
            thread.detailUserId ?? ''
          }:${thread.detailAvatar ?? ''}:${thread.detailAvatarUpdatedAt ?? ''}:${thread.replies
            .map(
              (reply) =>
                `${reply.id}:${reply.authorUserId ?? ''}:${reply.authorAvatar ?? ''}:${
                  reply.authorAvatarUpdatedAt ?? ''
                }`
            )
            .join(',')}:${(thread.members ?? [])
            .map(
              (member) =>
                `${member.userId ?? ''}:${member.avatar ?? ''}:${member.avatarUpdatedAt ?? ''}`
            )
            .join(',')}`
      )
      .join('|') ?? '';
  const chatSignature = backend.chatMessages?.length
    ? `${backend.chatMessages.length}:${
        backend.chatMessages[backend.chatMessages.length - 1].id
      }`
    : '';
  const crewSignature = backend.crews
    ? backend.crews
        .map(
          (crew) =>
            `${crew.id}:${crew.joined ? 1 : 0}:${crew.members}:${crew.online}:${crew.name}:${crew.visibility}:${crew.maxMembers}:${crew.allowMemberInvites ? 1 : 0}:${crew.role ?? ''}:${crew.isDefault ? 1 : 0}:${crew.invited ? 1 : 0}`
        )
        .join('|')
    : undefined;
  // Hydrate the local demo state from Convex so messages survive reloads and
  // stay in sync across tabs. Convex rows are scoped by account, so a brand-new
  // account reads nothing here and keeps its empty workspace.
  useEffect(() => {
    const remote = backend.inboxThreads;
    if (!remote?.length) return;
    setState((prev) => ({ ...prev, inbox: remote }));
  }, [inboxSignature]);

  useEffect(() => {
    const remote = backend.chatMessages;
    if (!remote?.length) return;
    setState((prev) => ({ ...prev, messages: remote }));
  }, [chatSignature]);

  useEffect(() => {
    const remote = backend.crews;
    if (remote === undefined) return;
    setState((prev) => ({ ...prev, crews: remote }));
  }, [crewSignature]);

  // Keep the call subscription alive for the whole call, not just while a call
  // screen is mounted. Navigation only changes the view; it never leaves the
  // room. `setActiveCall(null)` is reserved for End/Leave.
  useEffect(() => {
    if (!backend.enabled) return;
    backend.actions.setActiveCall(state.activeCallKey || null);
  }, [backend.enabled, state.activeCallKey]);

  // The URL is the source of truth. Every page and every zone has its own path,
  // so a refresh, a shared link and back/forward all open the same screen.
  const appliedRouteRef = useRef<{ pathname: string; zones: ZoneItem[] }>({
    pathname: '',
    zones: [],
  });
  useEffect(() => {
    const target = resolveRoute(pathname, state.zones);
    if (!target) return;
    const applied = appliedRouteRef.current;
    if (applied.pathname === pathname && applied.zones === state.zones) return;
    appliedRouteRef.current = { pathname, zones: state.zones };
    setActiveArtistId(target.artistId);
    setActiveAlbumId(target.albumId);
    setState((prev) => {
      const nextZoneId = target.zoneId ?? prev.activeZoneId;
      const nextReplayId = target.replayId ?? prev.activeReplayId;
      // A party id in the URL re-targets the party room; navigating elsewhere
      // keeps `activePartyExternalId` so the floating overlay survives.
      const nextPartyExternalId = target.partyId ?? prev.activePartyExternalId;
      if (
        prev.activeScreen === target.screen &&
        prev.activeZoneId === nextZoneId &&
        prev.activeReplayId === nextReplayId &&
        prev.activePartyExternalId === nextPartyExternalId
      ) {
        return prev;
      }
      return {
        ...prev,
        activeScreen: target.screen,
        activeZoneId: nextZoneId,
        activeReplayId: nextReplayId,
        activePartyExternalId: nextPartyExternalId,
      };
    });
  }, [pathname, state.zones]);

  useEffect(() => {
    // A reset pass still holds the previous account's state; skip that one write
    // so it cannot land in the new account's bucket.
    if (skipPersistRef.current) {
      skipPersistRef.current = false;
      return;
    }
    try {
      const serializableState: PersistedState = {
        ...state,
        musicTracks: sanitizePersistedTracks(state.musicTracks),
      };
      // Never persist live crew state; it is derived from Convex on every load.
      window.localStorage.setItem(
        workspaceStorageKey(loadedAccountRef.current),
        JSON.stringify({ ...serializableState, crews: [] })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  // `navigate` and `selectZone` change the URL; the effect above then moves the
  // workspace to the matching screen. One direction of data flow.
  const navigate = (screen: WorkspaceScreen) => {
    setSearchQuery('');
    setMobileNavOpen(false);
    setMobileZonesOpen(false);
    setState((prev) => (prev.activeScreen === screen ? prev : { ...prev, activeScreen: screen }));
    const zone = state.zones.find((z) => z.id === state.activeZoneId);
    const nextPath = screenPath(screen, {
      zoneSlug: zone?.slug,
      replayId: state.activeReplayId,
    });
    if (pathname !== nextPath) navigateUrl(nextPath);
  };

  const selectZone = (zoneId: string) => {
    setSearchQuery('');
    setMobileNavOpen(false);
    setMobileZonesOpen(false);
    const zone = state.zones.find((z) => z.id === zoneId);
    // The Dev zone opens the WryxOS virtual machine; the Design zone opens
    // WryxStudio. Other zones show the chat view.
    const opensDevVm = zoneId === 'dev' || zone?.name.trim().toLowerCase() === 'dev';
    const opensDesignStudio =
      zoneId === 'design' || zone?.name.trim().toLowerCase() === 'design';
    const nextPath = opensDevVm
      ? screenPath('dev-zone')
      : opensDesignStudio
      ? screenPath('design-zone')
      : zone
      ? zonePath(zone)
      : screenPath('dashboard');
    if (pathname !== nextPath || location.search !== '') navigateUrl(nextPath);
    setState((prev) => ({
      ...prev,
      activeZoneId: zoneId,
      activeScreen: opensDevVm
        ? 'dev-zone'
        : opensDesignStudio
        ? 'design-zone'
        : 'dashboard',
    }));
  };

  // Quitting WryxOS must land on the General chat zone. Staying on the dev
  // zone would make /zones/dev resolve back to the VM and reopen it.
  const quitDevZone = () => {
    setSearchQuery('');
    setMobileNavOpen(false);
    setMobileZonesOpen(false);
    const generalZone =
      state.zones.find((z) => z.slug === 'general' || z.id === 'general') ?? state.zones[0];
    setState((prev) => ({
      ...prev,
      activeZoneId: generalZone?.id ?? 'general',
      activeScreen: 'dashboard',
    }));
    const nextPath = generalZone ? zonePath(generalZone) : screenPath('dashboard');
    if (pathname !== nextPath) navigateUrl(nextPath);
  };

  const activeZone =
    state.zones.find((z) => z.id === state.activeZoneId) || state.zones[0];
  const activeReplay =
    state.replays.find((r) => r.id === state.activeReplayId) || state.replays[0];
  const activeTrack =
    state.musicTracks.find((t) => t.id === state.activeTrackId) || state.musicTracks[0];
  // Convex-backed likes and personal playlists; local persisted state is the
  // fallback when the live backend is not configured.
  const musicLikesLive: MusicLikedTrack[] = backend.musicLikes ?? state.musicLibraryLikes;
  const musicPlaylistsLive: MusicUserPlaylist[] =
    backend.musicPlaylists ?? state.musicLibraryPlaylists;
  const musicLikedIdSignature = musicLikesLive
    .map((track) => track.id)
    .sort()
    .join('|');
  const unreadInboxCount = countUnreadInbox(backendInbox ?? state.inbox);
  const userAvatar = resolveCustomImage(state.settings.avatarUrl, IMAGES.avatarDefault);
  const currentUserId = backend.viewerProfile?.userId;
  // Live avatar directory: Convex profiles plus the viewer's local avatar so
  // Settings uploads show instantly before the mutation round-trip.
  const avatarProfiles = useMemo<Record<string, UserAvatarProfile>>(() => {
    const map: Record<string, UserAvatarProfile> = { ...(backend.userProfiles ?? {}) };
    const viewer = backend.viewerProfile;
    if (viewer?.userId) {
      map[viewer.userId] = {
        id: viewer.userId,
        name: state.settings.displayName || viewer.name,
        avatarUrl: resolveCustomImage(
          state.settings.avatarUrl || viewer.avatarUrl,
          IMAGES.avatarDefault
        ),
        avatarUpdatedAt: viewer.avatarUpdatedAt,
      };
    }
    return map;
  }, [
    backend.userProfiles,
    backend.viewerProfile,
    state.settings.avatarUrl,
    state.settings.displayName,
  ]);
  const isAdminScreen =
    state.activeScreen === 'admin-overview' ||
    state.activeScreen === 'admin-users' ||
    state.activeScreen === 'admin-moderation' ||
    state.activeScreen === 'admin-streams';

  // --- Music Engine Synchronization & Transport Handlers ---
  const musicStateRef = useRef({
    tracks: state.musicTracks,
    activeTrack,
    queueIds: state.musicQueueIds,
    shuffle: state.musicShuffle,
    repeat: state.musicRepeat,
  });
  musicStateRef.current = {
    tracks: state.musicTracks,
    activeTrack,
    queueIds: state.musicQueueIds,
    shuffle: state.musicShuffle,
    repeat: state.musicRepeat,
  };

  useEffect(() => {
    wryxMusicEngine.setVolume(state.musicVolume, musicMuted);
  }, [state.musicVolume, musicMuted]);

  useEffect(() => {
    wryxMusicEngine.setEqPreset(state.musicEq);
  }, [state.musicEq]);

  // Keep the player's heart icon in step with the saved Liked Songs library.
  useEffect(() => {
    const likedIds = new Set(
      musicLikedIdSignature ? musicLikedIdSignature.split('|') : []
    );
    setState((prev) => {
      let changed = false;
      const musicTracks = prev.musicTracks.map((track) => {
        if (track.source !== 'jamendo') return track;
        const shouldBeLiked = likedIds.has(track.id);
        if (track.liked === shouldBeLiked) return track;
        changed = true;
        return { ...track, liked: shouldBeLiked };
      });
      return changed ? { ...prev, musicTracks } : prev;
    });
  }, [musicLikedIdSignature]);

  useEffect(() => {
    return () => {
      wryxMusicEngine.stopAll();
    };
  }, []);

  const handleAdvanceTrack = useCallback((fromTrackEnd = false) => {
    const { tracks, activeTrack: cur, queueIds, shuffle, repeat } = musicStateRef.current;
    if (!cur) return;
    const { nextTrackId, remainingQueue } = getNextTrackId(tracks, cur.id, queueIds, {
      shuffle,
      repeat,
      fromTrackEnd,
    });
    if (!nextTrackId) {
      wryxMusicEngine.pause();
      setIsMusicPlaying(false);
      setMusicTimeSec(0);
      return;
    }
    const targetTrack = tracks.find((t) => t.id === nextTrackId);
    if (!targetTrack) return;
    setState((prev) => ({
      ...prev,
      activeTrackId: targetTrack.id,
      musicQueueIds: remainingQueue,
    }));
    setMusicTimeSec(0);
    setIsMusicPlaying(true);
    wryxMusicEngine.playTrack(targetTrack, 0);
  }, []);

  useEffect(() => {
    wryxMusicEngine.setCallbacks({
      onTimeUpdate: (currentSec, durationSec) => {
        setMusicTimeSec(currentSec);
        if (durationSec && durationSec > 1) {
          setState((prev) => ({
            ...prev,
            musicTracks: prev.musicTracks.map((t) =>
              t.id === prev.activeTrackId && Math.abs(t.durationSec - Math.round(durationSec)) > 2
                ? { ...t, durationSec: Math.round(durationSec) }
                : t
            ),
          }));
        }
      },
      onEnded: () => {
        handleAdvanceTrack(true);
      },
    });
  }, [handleAdvanceTrack]);

  useEffect(() => {
    if (!isMusicPlaying || !activeTrack) return;
    const timer = window.setInterval(() => {
      if (wryxMusicEngine.getIsUsingHtmlAudio()) return;
      setMusicTimeSec((prev) => {
        const next = prev + 1;
        if (next >= activeTrack.durationSec) {
          window.setTimeout(() => handleAdvanceTrack(true), 0);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isMusicPlaying, activeTrack, handleAdvanceTrack]);

  const handleSelectTrack = (trackId: string, autoPlay = true) => {
    const target = state.musicTracks.find((t) => t.id === trackId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      activeTrackId: target.id,
      musicQueueIds: prev.musicQueueIds.filter((id) => id !== target.id),
    }));
    setMusicTimeSec(0);
    if (autoPlay) {
      setIsMusicPlaying(true);
      wryxMusicEngine.playTrack(target, 0);
    } else {
      wryxMusicEngine.pause();
      setIsMusicPlaying(false);
    }
  };

  const handleToggleMusicPlay = () => {
    if (!activeTrack) return;
    if (isMusicPlaying) {
      wryxMusicEngine.pause();
      setIsMusicPlaying(false);
    } else {
      setIsMusicPlaying(true);
      wryxMusicEngine.resume(activeTrack, musicTimeSec);
    }
  };

  const handlePrevTrack = () => {
    if (!activeTrack) return;
    const prevAction = getPreviousTrackAction(state.musicTracks, activeTrack.id, musicTimeSec);
    if (prevAction.action === 'restart' || !prevAction.trackId) {
      setMusicTimeSec(0);
      wryxMusicEngine.seekHtmlAudio(0);
      if (isMusicPlaying) {
        wryxMusicEngine.playTrack(activeTrack, 0);
      }
      return;
    }
    const target = state.musicTracks.find((t) => t.id === prevAction.trackId);
    if (!target) return;
    setState((prev) => ({ ...prev, activeTrackId: target.id }));
    setMusicTimeSec(0);
    if (isMusicPlaying) {
      wryxMusicEngine.playTrack(target, 0);
    }
  };

  const handleSeekMusic = (sec: number) => {
    if (!activeTrack) return;
    const clamped = Math.max(0, Math.min(activeTrack.durationSec, sec));
    setMusicTimeSec(clamped);
    wryxMusicEngine.seekHtmlAudio(clamped);
  };

  const handleSetMusicLike = async (
    snapshot: JamendoTrackSnapshot,
    liked: boolean
  ): Promise<boolean> => {
    setState((prev) => {
      const musicTracks = prev.musicTracks.some((track) => track.id === snapshot.id)
        ? prev.musicTracks.map((track) =>
            track.id === snapshot.id ? { ...track, liked } : track
          )
        : prev.musicTracks;
      if (backend.enabled) return { ...prev, musicTracks };
      const musicLibraryLikes = liked
        ? [
            { ...snapshot, createdAt: Date.now() },
            ...prev.musicLibraryLikes.filter((row) => row.id !== snapshot.id),
          ]
        : prev.musicLibraryLikes.filter((row) => row.id !== snapshot.id);
      return { ...prev, musicTracks, musicLibraryLikes };
    });
    if (!backend.enabled) return true;
    const ok = await backend.actions.setMusicLike(snapshot, liked);
    if (!ok) showToast('Could not update Liked Songs. Please try again.');
    return ok;
  };

  const handleToggleDisplayLike = (track: DisplayMusicTrack) => {
    const liked = !musicLikesLive.some((row) => row.id === track.id);
    showToast(
      liked
        ? `Saved "${track.title}" to Liked Songs`
        : `Removed "${track.title}" from Liked Songs`
    );
    void handleSetMusicLike(snapshotFromDisplay(track), liked);
  };

  const handleToggleJamendoTrackLike = (track: JamendoTrack) => {
    const snapshot = snapshotFromDisplay(displayFromJamendo(track));
    const liked = !musicLikesLive.some((row) => row.id === snapshot.id);
    showToast(
      liked
        ? `Saved "${track.title}" to Liked Songs`
        : `Removed "${track.title}" from Liked Songs`
    );
    void handleSetMusicLike(snapshot, liked);
  };

  const handleToggleTrackLike = (trackId: string) => {
    const target = state.musicTracks.find((t) => t.id === trackId);
    if (!target) return;
    if (target.source === 'jamendo') {
      const existingLike = musicLikesLive.find((row) => row.id === trackId);
      const liked = !(existingLike || target.liked);
      const snapshot = existingLike
        ? snapshotFromDisplay(displayFromSnapshot(existingLike))
        : snapshotMusicTrack(target);
      setState((prev) => ({
        ...prev,
        musicTracks: prev.musicTracks.map((t) =>
          t.id === trackId ? { ...t, liked } : t
        ),
      }));
      showToast(
        liked
          ? `Saved "${target.title}" to Liked Songs`
          : `Removed "${target.title}" from Liked Songs`
      );
      void handleSetMusicLike(snapshot, liked);
      return;
    }
    setState((prev) => ({
      ...prev,
      musicTracks: prev.musicTracks.map((t) =>
        t.id === trackId ? { ...t, liked: !t.liked } : t
      ),
    }));
    showToast(
      target.liked
        ? `Removed "${target.title}" from Favorites`
        : `Saved "${target.title}" to Favorites`
    );
  };

  const handleToggleTrackQueue = (trackId: string) => {
    const target = state.musicTracks.find((t) => t.id === trackId);
    const wasQueued = state.musicQueueIds.includes(trackId);
    setState((prev) => ({
      ...prev,
      musicQueueIds: toggleQueueTrack(prev.musicQueueIds, trackId),
    }));
    if (target) {
      showToast(wasQueued ? `Removed "${target.title}" from queue` : `Added "${target.title}" to Up Next`);
    }
  };

  const handlePlayNextQueueTrack = (trackId: string) => {
    const target = state.musicTracks.find((t) => t.id === trackId);
    setState((prev) => ({
      ...prev,
      musicQueueIds: playNextTrack(prev.musicQueueIds, trackId),
    }));
    if (target) showToast(`"${target.title}" will play next`);
  };

  const handleRemoveQueueTrack = (trackId: string) => {
    const target = state.musicTracks.find((t) => t.id === trackId);
    setState((prev) => ({
      ...prev,
      musicQueueIds: removeQueueTrack(prev.musicQueueIds, trackId),
    }));
    if (target) showToast(`Removed "${target.title}" from queue`);
  };

  const handleMoveQueueTrack = (trackId: string, delta: -1 | 1) => {
    setState((prev) => {
      const index = prev.musicQueueIds.indexOf(trackId);
      if (index < 0) return prev;
      const musicQueueIds = moveQueueTrack(prev.musicQueueIds, index, delta);
      return musicQueueIds === prev.musicQueueIds ? prev : { ...prev, musicQueueIds };
    });
  };

  const handleAddMusicTrack = (payload: MusicTrackAddPayload) => {
    const fallbackCover = VIBE_DEFAULT_COVERS[payload.vibe];
    const existing = payload.id
      ? state.musicTracks.find((track) => track.id === payload.id)
      : undefined;
    const id = payload.id ?? `trk-${Date.now()}`;
    const created: MusicTrack = existing
      ? {
          ...existing,
          title: payload.title.trim() || existing.title,
          artist: payload.artist.trim() || existing.artist,
          vibe: payload.vibe,
          album: payload.album?.trim() || existing.album,
          coverImage: payload.coverImage?.trim() || existing.coverImage,
          audioUrl: payload.audioUrl?.trim() || existing.audioUrl,
          durationSec: payload.durationSec || existing.durationSec,
          source: payload.source ?? existing.source,
          nonCommercial: payload.nonCommercial ?? existing.nonCommercial,
          artistId: payload.artistId ?? existing.artistId ?? null,
          albumId: payload.albumId ?? existing.albumId ?? null,
          licenseCcurl: payload.licenseCcurl ?? existing.licenseCcurl ?? null,
          isCustom: true,
          liked:
            payload.source === 'jamendo'
              ? musicLikesLive.some((row) => row.id === existing.id)
              : existing.liked,
        }
      : {
          ...createCustomTrack({
            id,
            title: payload.title,
            artist: payload.artist,
            vibe: payload.vibe,
            coverImage: payload.coverImage?.trim() || fallbackCover,
            addedBy: state.settings.displayName,
            audioUrl: payload.audioUrl,
            durationSec: payload.durationSec,
            album: payload.album,
            source: payload.source,
            nonCommercial: payload.nonCommercial,
            artistId: payload.artistId,
            albumId: payload.albumId,
            licenseCcurl: payload.licenseCcurl,
          }),
          liked:
            payload.source === 'jamendo'
              ? musicLikesLive.some((row) => row.id === id)
              : false,
        };
    setState((prev) => ({
      ...prev,
      musicTracks: mergeTracksById(prev.musicTracks, created),
      activeTrackId: created.id,
      musicQueueIds: prev.musicQueueIds.filter((queueId) => queueId !== created.id),
    }));
    setMusicTimeSec(0);
    setIsMusicPlaying(true);
    wryxMusicEngine.playTrack(created, 0);
    showToast(`Now playing "${created.title}"!`);
  };

  /** Saved Jamendo snapshots may predate a fresh stream token; refresh on demand. */
  const resolvePlayableSnapshot = async (
    snapshot: JamendoTrackSnapshot
  ): Promise<JamendoTrackSnapshot | null> => {
    if (snapshot.streamUrl || !snapshot.id.startsWith('jamendo-')) return snapshot;
    try {
      const { track: fresh } = await jamendoApi.track(snapshot.id.slice('jamendo-'.length));
      if (!fresh.streamAllowed || !fresh.streamUrl) return null;
      return snapshotFromDisplay(displayFromJamendo(fresh));
    } catch {
      return null;
    }
  };

  const buildPlayableTrack = (snapshot: JamendoTrackSnapshot): MusicTrack => {
    const existing = state.musicTracks.find((track) => track.id === snapshot.id);
    const liked = musicLikesLive.some((row) => row.id === snapshot.id);
    if (existing) {
      return {
        ...existing,
        title: snapshot.title || existing.title,
        artist: snapshot.artist || existing.artist,
        album: snapshot.album ?? existing.album,
        coverImage: snapshot.coverImage ?? existing.coverImage,
        durationSec: snapshot.durationSec || existing.durationSec,
        audioUrl: snapshot.streamUrl ?? existing.audioUrl,
        vibe: snapshot.vibe,
        nonCommercial: snapshot.nonCommercial,
        liked,
        artistId: snapshot.artistId,
        albumId: snapshot.albumId,
        licenseCcurl: snapshot.licenseCcurl,
      };
    }
    return {
      ...musicTrackFromSnapshot(
        snapshot,
        state.settings.displayName,
        VIBE_DEFAULT_COVERS[snapshot.vibe]
      ),
      liked,
    };
  };

  const handlePlayLibrarySnapshot = async (snapshot: JamendoTrackSnapshot) => {
    const resolved = await resolvePlayableSnapshot(snapshot);
    if (!resolved) {
      showToast('Jamendo did not return a licensed stream for that track.');
      return;
    }
    const target = buildPlayableTrack(resolved);
    setState((prev) => ({
      ...prev,
      musicTracks: mergeTracksById(prev.musicTracks, target),
      activeTrackId: target.id,
      musicQueueIds: prev.musicQueueIds.filter((queueId) => queueId !== target.id),
    }));
    setMusicTimeSec(0);
    setIsMusicPlaying(true);
    wryxMusicEngine.playTrack(target, 0);
  };

  const handlePlayDisplayTrack = (track: DisplayMusicTrack) => {
    void handlePlayLibrarySnapshot(snapshotFromDisplay(track));
  };

  const handlePlayNextLibrarySnapshot = async (snapshot: JamendoTrackSnapshot) => {
    if (activeTrack?.id === snapshot.id) {
      showToast(`"${snapshot.title}" is already playing`);
      return;
    }
    const resolved = await resolvePlayableSnapshot(snapshot);
    if (!resolved) {
      showToast('Jamendo did not return a licensed stream for that track.');
      return;
    }
    const target = buildPlayableTrack(resolved);
    setState((prev) => ({
      ...prev,
      musicTracks: mergeTracksById(prev.musicTracks, target),
      musicQueueIds: playNextTrack(prev.musicQueueIds, target.id),
    }));
    showToast(`"${target.title}" will play next`);
  };

  const handlePlayNextDisplayTrack = (track: DisplayMusicTrack) => {
    void handlePlayNextLibrarySnapshot(snapshotFromDisplay(track));
  };

  const handleCreateMusicPlaylist = async (
    name: string,
    description?: string
  ): Promise<boolean> => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return false;
    const cleanDesc = description?.trim().slice(0, 240) || undefined;
    if (backend.enabled) {
      const id = await backend.actions.createMusicPlaylist({
        name: trimmed,
        description: cleanDesc,
      });
      if (!id) {
        showToast('Could not create the playlist. Please try again.');
        return false;
      }
      showToast(`Created playlist "${trimmed}"`);
      return true;
    }
    const now = Date.now();
    const playlist: MusicUserPlaylist = {
      id: `pl-local-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      description: cleanDesc,
      createdAt: now,
      updatedAt: now,
      tracks: [],
    };
    setState((prev) => ({
      ...prev,
      musicLibraryPlaylists: [playlist, ...prev.musicLibraryPlaylists],
    }));
    showToast(`Created playlist "${playlist.name}"`);
    return true;
  };

  const handleUpdateMusicPlaylist = async (
    playlistId: string,
    patch: { name?: string; description?: string }
  ): Promise<boolean> => {
    const cleanName =
      patch.name !== undefined ? patch.name.trim().slice(0, 80) : undefined;
    if (patch.name !== undefined && !cleanName) return false;
    const cleanDesc =
      patch.description !== undefined
        ? patch.description.trim().slice(0, 240)
        : undefined;
    if (backend.enabled) {
      const ok = await backend.actions.updateMusicPlaylist(playlistId, {
        name: cleanName,
        description: cleanDesc,
      });
      if (!ok) {
        showToast('Could not update the playlist. Please try again.');
        return false;
      }
      showToast('Playlist updated.');
      return true;
    }
    setState((prev) => ({
      ...prev,
      musicLibraryPlaylists: prev.musicLibraryPlaylists.map((playlist) =>
        playlist.id === playlistId
          ? {
              ...playlist,
              name: cleanName ?? playlist.name,
              description:
                patch.description !== undefined ? cleanDesc : playlist.description,
              updatedAt: Date.now(),
            }
          : playlist
      ),
    }));
    showToast('Playlist updated.');
    return true;
  };

  const handleDeleteMusicPlaylist = async (playlistId: string): Promise<boolean> => {
    if (backend.enabled) {
      const ok = await backend.actions.deleteMusicPlaylist(playlistId);
      if (!ok) {
        showToast('Could not delete the playlist. Please try again.');
        return false;
      }
      showToast('Playlist deleted.');
      return true;
    }
    setState((prev) => ({
      ...prev,
      musicLibraryPlaylists: prev.musicLibraryPlaylists.filter(
        (playlist) => playlist.id !== playlistId
      ),
    }));
    showToast('Playlist deleted.');
    return true;
  };

  const handleAddMusicPlaylistTrack = async (
    playlistId: string,
    snapshot: JamendoTrackSnapshot
  ): Promise<boolean> => {
    if (backend.enabled) {
      return backend.actions.addMusicPlaylistTrack(playlistId, snapshot);
    }
    const playlist = state.musicLibraryPlaylists.find((row) => row.id === playlistId);
    if (!playlist) return false;
    if (playlist.tracks.some((track) => track.id === snapshot.id)) return true;
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      musicLibraryPlaylists: prev.musicLibraryPlaylists.map((row) =>
        row.id === playlistId
          ? {
              ...row,
              updatedAt: now,
              tracks: [
                ...row.tracks,
                { ...snapshot, position: row.tracks.length, addedAt: now },
              ],
            }
          : row
      ),
    }));
    return true;
  };

  const handleRemoveMusicPlaylistTrack = async (
    playlistId: string,
    trackId: string
  ): Promise<boolean> => {
    if (backend.enabled) {
      const ok = await backend.actions.removeMusicPlaylistTrack(playlistId, trackId);
      if (!ok) showToast('Could not remove the track. Please try again.');
      return ok;
    }
    const playlist = state.musicLibraryPlaylists.find((row) => row.id === playlistId);
    if (!playlist) return false;
    setState((prev) => ({
      ...prev,
      musicLibraryPlaylists: prev.musicLibraryPlaylists.map((row) =>
        row.id === playlistId
          ? {
              ...row,
              updatedAt: Date.now(),
              tracks: row.tracks
                .filter((track) => track.id !== trackId)
                .map((track, index) => ({ ...track, position: index })),
            }
          : row
      ),
    }));
    return true;
  };

  const handleCreateAndAddToMusicPlaylist = async (
    name: string,
    snapshot: JamendoTrackSnapshot
  ): Promise<boolean> => {
    const trimmed = name.trim().slice(0, 80);
    if (!trimmed) return false;
    if (backend.enabled) {
      const id = await backend.actions.createMusicPlaylist({ name: trimmed });
      if (!id) {
        showToast('Could not create the playlist. Please try again.');
        return false;
      }
      const ok = await backend.actions.addMusicPlaylistTrack(id, snapshot);
      if (!ok) {
        showToast('Playlist created, but the track could not be added.');
        return false;
      }
      showToast(`Created "${trimmed}" and added "${snapshot.title}"`);
      return true;
    }
    const now = Date.now();
    const playlist: MusicUserPlaylist = {
      id: `pl-local-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      createdAt: now,
      updatedAt: now,
      tracks: [{ ...snapshot, position: 0, addedAt: now }],
    };
    setState((prev) => ({
      ...prev,
      musicLibraryPlaylists: [playlist, ...prev.musicLibraryPlaylists],
    }));
    showToast(`Created "${trimmed}" and added "${snapshot.title}"`);
    return true;
  };

  const handleAddToPlaylistRequest = (snapshot: JamendoTrackSnapshot) => {
    setPlaylistPickerTrack(snapshot);
  };

  const handlePickerAdd = async (
    playlistId: string,
    snapshot: JamendoTrackSnapshot
  ): Promise<boolean> => {
    const ok = await handleAddMusicPlaylistTrack(playlistId, snapshot);
    if (ok) {
      const playlist = musicPlaylistsLive.find((row) => row.id === playlistId);
      showToast(`Added "${snapshot.title}" to "${playlist?.name ?? 'playlist'}"`);
    } else {
      showToast('Could not add the track to the playlist. Please try again.');
    }
    return ok;
  };

  const openMusicArtist = (artistId: string) => {
    setActiveArtistId(artistId);
    setActiveAlbumId(undefined);
    const nextPath = `/music/artists/${artistId}`;
    if (pathname !== nextPath) navigateUrl(nextPath);
  };

  const openMusicAlbum = (albumId: string) => {
    setActiveAlbumId(albumId);
    setActiveArtistId(undefined);
    const nextPath = `/music/albums/${albumId}`;
    if (pathname !== nextPath) navigateUrl(nextPath);
  };

  const handleSendMessage = (channelId: string, text: string, attachmentImage?: string) => {
    const now = new Date();
    const timestamp = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const newMessage: ChatMessage = {
      id: `m-${Date.now()}`,
      zoneId: state.activeZoneId,
      channelId,
      authorName: state.settings.displayName,
      authorAvatar: userAvatar,
      authorRingClass: 'ring-dark-primary/50',
      timestamp,
      text,
      attachmentImage,
      reactions: [],
    };
    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, newMessage],
      zones: prev.zones.map((z) =>
        z.id === prev.activeZoneId ? { ...z, messageCount: z.messageCount + 1 } : z
      ),
    }));

    if (backend.enabled) backend.actions.sendChatMessage(newMessage);
  };

  const handleToggleReaction = (messageId: string, reactionId: string) => {
    setState((prev) => ({
      ...prev,
      messages: toggleMessageReaction(prev.messages, messageId, reactionId),
    }));
    if (backend.enabled) backend.actions.toggleReaction(messageId, reactionId);
  };

  const handleCreateZone = (payload: CreateZonePayload): string | null => {
    const nameError = validateZoneName(payload.name, state.zones);
    if (nameError) return nameError;

    const newZone = createZone(
      {
        name: payload.name,
        icon: payload.icon,
        description: payload.description,
        visibility: payload.visibility,
        createdBy: currentUserEmail ?? '',
        createdByName: user?.name,
        members: [],
      },
      state.zones,
      String(Date.now()).slice(-3)
    );
    const welcomeMsg: ChatMessage = zoneActivityMessage(
      newZone,
      state.settings.displayName,
      userAvatar,
      `Created the ${newZone.name} zone! Ready for squad syncs.`,
      'Just now'
    );

    setState((prev) => ({
      ...prev,
      zones: [...prev.zones, newZone],
      messages: [...prev.messages, welcomeMsg],
      activeZoneId: newZone.id,
      activeScreen: 'dashboard',
    }));
    if (backend.enabled) {
      backend.actions.createZone(newZone);
      backend.actions.sendChatMessage(welcomeMsg);
    }
    // Custom zones get their own URL: /zones/<slug>.
    if (pathname !== zonePath(newZone)) navigateUrl(zonePath(newZone));
    showToast(`Zone "${newZone.name}" created!`);
    return null;
  };

  const handleUpdateZone = (
    zoneId: string,
    patch: { name: string; description: string; visibility: ZoneVisibility }
  ): string | null => {
    const targetZone = state.zones.find((candidate) => candidate.id === zoneId);
    if (!targetZone || !canManageZone(targetZone, currentUserEmail)) {
      return 'You do not have permission to edit this zone.';
    }
    const nameError = validateZoneName(patch.name, state.zones, zoneId);
    if (nameError) return nameError;

    setState((prev) => ({
      ...prev,
      zones: prev.zones.map((zone) =>
        zone.id === zoneId
          ? {
              ...zone,
              name: patch.name.trim(),
              description:
                patch.description.trim() || `Collaborative space for ${patch.name.trim()}.`,
              visibility: patch.visibility,
            }
          : zone
      ),
    }));
    showToast('Zone details updated.');
    return null;
  };

  const handleArchiveZone = (zoneId: string, archived: boolean) => {
    const zone = state.zones.find((candidate) => candidate.id === zoneId);
    if (!zone || !canManageZone(zone, currentUserEmail)) {
      showToast('You do not have permission to change this zone.');
      return;
    }
    if (archived && zoneId === 'general') {
      showToast('The General zone cannot be archived.');
      return;
    }

    setState((prev) => ({
      ...prev,
      zones: prev.zones.map((candidate) =>
        candidate.id === zoneId
          ? { ...candidate, archivedAt: archived ? Date.now() : undefined }
          : candidate
      ),
    }));
    showToast(archived ? `Archived "${zone.name}".` : `Restored "${zone.name}".`);
  };

  const handleDeleteZone = (zoneId: string) => {
    const zone = state.zones.find((candidate) => candidate.id === zoneId);
    if (!zone) return;
    if (zoneId === 'general') {
      showToast('The General zone cannot be removed.');
      return;
    }
    if (!canManageZone(zone, currentUserEmail)) {
      showToast('You do not have permission to remove this zone.');
      return;
    }

    setState((prev) => {
      const next = removeZoneSafely(prev.zones, zoneId, prev.activeZoneId);
      return {
        ...prev,
        zones: next.zones,
        messages: prev.messages.filter((message) => message.zoneId !== zoneId),
        activeZoneId: next.activeZoneId,
      };
    });
    if (backend.enabled) backend.actions.deleteZone(zoneId);
    showToast(`Removed "${zone.name}" and its messages.`);
  };

  const handleChangeStatus = (status: UserSettings['status']) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, status } }));
    showToast(`Status updated to ${status}`);
  };

  const handleSignOut = () => {
    // Clerk resolves asynchronously; the local session clears synchronously.
    void Promise.resolve(signOut()).finally(() => {
      window.location.assign('/login');
    });
  };

  const handleStartCall = (
    roomTitle?: string,
    options?: {
      kind?: 'voice' | 'video';
      participants?: CallParticipant[];
      threadId?: string;
      scope?: 'direct' | 'clan' | 'party';
    }
  ) => {
    const kind = options?.kind ?? 'video';
    const title = roomTitle || `${activeZone.name} · Arena Sync`;
    const participants = options?.participants ?? [];
    const clientKey = `call-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    setState((prev) => ({
      ...prev,
      activeCallRoom: title,
      activeCallKind: kind,
      activeCallParticipants: participants,
      activeCallKey: clientKey,
      activeScreen: 'video-call',
    }));

    if (backend.enabled) {
      backend.actions.startCall(
        {
          clientKey,
          kind,
          scope: options?.scope ?? (options?.threadId ? 'direct' : 'party'),
          title,
          threadId: options?.threadId,
          participants: participants.map((participant) => ({
            name: participant.name,
            email: participant.email,
            avatar: participant.avatar,
            initials: participant.initials,
          })),
        },
        state.settings.displayName,
        { name: state.settings.displayName, email: currentUserEmail ?? undefined }
      );
      backend.actions.setActiveCall(clientKey);
    }

    // Direct 1-on-1 calls get the compact call layout, everything else the
    // full meeting room.
    const scope = options?.scope ?? (options?.threadId ? 'direct' : 'party');
    const nextScreen = scope === 'direct' ? 'direct-call' : 'video-call';
    callReturnScreenRef.current = nextScreen;
    const nextPath = screenPath(nextScreen);
    if (pathname !== nextPath) navigateUrl(nextPath);
    setState((prev) => ({ ...prev, activeScreen: nextScreen }));
  };

  // --- Call plumbing (identity, WebRTC config, Watch Party) ---
  const callCaller = {
    name: state.settings.displayName,
    email: currentUserEmail ?? undefined,
  };
  const [webRTCConfig, setWebRTCConfig] = useState<WebRTCRoomConfig | null>(null);
  const webRTCConfigRequestRef = useRef(0);
  // The screen the call started on. PiP "Return to call" uses this instead of
  // whichever view happens to be mounted, and navigation never changes it.
  const callReturnScreenRef = useRef<'video-call' | 'direct-call' | 'party-room'>(
    'video-call'
  );

  const loadWebRTCConfig = useCallback(async () => {
    if (!backend.enabled || !state.activeCallKey) return null;
    const request = (webRTCConfigRequestRef.current += 1);
    const config = await backend.actions.getWebRTCConfig(
      state.activeCallKey,
      { name: state.settings.displayName, email: currentUserEmail ?? undefined },
      false,
      state.activeCallKind !== 'video'
    );
    // Ignore stale responses when the call was left or replaced meanwhile.
    if (request === webRTCConfigRequestRef.current) setWebRTCConfig(config);
    return config;
  }, [
    backend.enabled,
    currentUserEmail,
    state.activeCallKey,
    state.activeCallKind,
    state.settings.displayName,
  ]);

  // Navigation no longer ends a call. The room config and the WebRTC engine
  // live as long as `activeCallKey`; only End/Leave clears them, so leaving a
  // call view must never tear down media.

  // Load the room config immediately, then retry transient failures (Convex
  // wake-up, join race) with backoff instead of leaving the call media-less.
  // It stays loaded while the call is active, even on other screens, so PiP
  // and background audio keep working after navigation.
  useEffect(() => {
    if (!state.activeCallKey) return;
    let cancelled = false;
    let timer: number | null = null;
    let attempt = 0;
    const load = async () => {
      const config = await loadWebRTCConfig();
      if (cancelled || config) return;
      const delay = nextWebRTCConfigRetryDelay(attempt);
      attempt += 1;
      if (delay === null) return;
      timer = window.setTimeout(() => {
        void load();
      }, delay);
    };
    void load();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [state.activeCallKey, loadWebRTCConfig]);

  // A call is answered only when the room is live and both people joined.
  const joinedCount =
    backend.activeCallParticipants?.filter((participant) => participant.status === 'joined')
      .length ?? 0;
  const [demoAnswered, setDemoAnswered] = useState(false);
  const [acceptPending, setAcceptPending] = useState(false);
  const callAnswered = backend.enabled
    ? Boolean(backend.activeCall?.status === 'live' && joinedCount >= 2)
    : demoAnswered;
  const answeredAtRef = useRef<number | null>(null);

  // The server roster is authoritative once Convex answers; the local list is
  // only the optimistic invite list used before the first subscription update.
  const callParticipants = backend.activeCallParticipants?.length
    ? backend.activeCallParticipants
    : state.activeCallParticipants;

  // Feed the one global call engine. `sameCallSession` keeps unrelated renders
  // and navigation from touching the peer connections; only a real call change
  // (new room, roster, media defaults, ICE config) reaches `useWebRTC`.
  const startCallSession = callEngine.startSession;
  useEffect(() => {
    if (!webRTCConfig?.configured || !state.activeCallKey) return;
    // Direct calls used to mount their media stage only after the peer answered;
    // keep that behavior. Group rooms and voice channels start as soon as the
    // room config is available.
    const answered = callAnswered || demoAnswered;
    const mediaReady =
      callReturnScreenRef.current !== 'direct-call' || answered;
    startCallSession({
      clientKey: state.activeCallKey,
      configured: webRTCConfig.configured && mediaReady,
      kind: state.activeCallKind === 'video' ? 'video' : 'voice',
      callerName: callCaller.name,
      callerEmail: callCaller.email,
      selfId: webRTCConfig.selfParticipantId ?? null,
      participants: callParticipants.map((person) => ({
        id: person.id,
        name: person.name,
        email: person.email,
        avatar: person.avatar,
        initials: person.initials,
        status: person.status,
        isMuted: person.isMuted,
        isCameraOn: person.isCameraOn,
        isScreenSharing: person.isScreenSharing,
      })),
      iceServers: webRTCConfig.iceServers,
      startWithAudioMuted: Boolean(webRTCConfig.startWithAudioMuted),
      startWithVideoMuted: Boolean(webRTCConfig.startWithVideoMuted),
      timerRunning: answered,
      screen: callReturnScreenRef.current,
      title: state.activeCallRoom,
    });
  }, [
    startCallSession,
    webRTCConfig,
    state.activeCallKey,
    state.activeCallKind,
    state.activeCallRoom,
    callCaller.name,
    callCaller.email,
    callParticipants,
    callAnswered,
    demoAnswered,
  ]);

  useEffect(() => {
    // Only a genuinely new/ended call clears the answered timestamp. Navigating
    // away from the call view must not turn a connected call into "Missed".
    if (!state.activeCallKey) {
      answeredAtRef.current = null;
      setDemoAnswered(false);
      return;
    }
    // Demo mode has no second user, so a simulated receiver answers after 4s.
    if (!backend.enabled && callReturnScreenRef.current === 'direct-call' && !demoAnswered) {
      const timer = window.setTimeout(() => setDemoAnswered(true), 4000);
      return () => window.clearTimeout(timer);
    }
    return;
  }, [backend.enabled, demoAnswered, state.activeCallKey]);

  useEffect(() => {
    if (callAnswered && answeredAtRef.current === null) answeredAtRef.current = Date.now();
  }, [callAnswered]);

  /** Logs the connected duration, or "Missed call" when nobody answered. */
  const logCallToInbox = () => {
    const peerName = state.activeCallParticipants[0]?.name;
    if (!peerName) return;
    const target = state.inbox.find((item) => !item.isGroup && item.senderName === peerName);
    if (!target) return;
    const label = (() => {
      const startedAt = answeredAtRef.current;
      if (!startedAt) return 'Missed call';
      const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      const mm = String(Math.floor(total / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      return `${state.activeCallKind === 'video' ? 'Video' : 'Voice'} call · ${mm}:${ss}`;
    })();
    const line = {
      id: `rep-${Date.now()}`,
      author: 'System',
      text: label,
      timestamp: 'Just now',
      createdAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((item) =>
        item.id === target.id ? { ...item, replies: [...item.replies, line] } : item
      ),
    }));
    if (backend.enabled) backend.actions.sendInboxMessage(target.id, 'System', label);
    answeredAtRef.current = null;
  };

  const acceptIncomingCall = (call: IncomingCall) => {
    primeCallAudio();
    setAcceptPending(true);
    // Accept is fire-and-forget on the backend bridge, so clear the incoming
    // list immediately and let the backend roster drive the call screen.
    backend.actions.acceptCall(call.clientKey, callCaller);
    backend.actions.setActiveCall(call.clientKey);
    const nextScreen = call.scope === 'direct' ? 'direct-call' : 'video-call';
    callReturnScreenRef.current = nextScreen;
    setState((prev) => ({
      ...prev,
      activeCallRoom: call.title,
      activeCallKind: call.kind,
      activeCallKey: call.clientKey,
      activeCallParticipants: [
        {
          id: `call-${call.clientKey}`,
          name: call.startedBy,
        },
      ],
      activeScreen: nextScreen,
    }));
    setAcceptPending(false);
    const nextPath = screenPath(nextScreen);
    if (pathname !== nextPath) navigateUrl(nextPath);
  };

  const declineIncomingCall = (call: IncomingCall) => {
    backend.actions.declineCall(call.clientKey, callCaller);
  };

  const handleStartFriendCall = (friend: FriendProfile, kind: 'voice' | 'video') => {
    primeCallAudio();
    const initials = friend.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
    handleStartCall(
      `${friend.name} · ${kind === 'video' ? 'Video' : 'Voice'} Call`,
      {
        kind,
        scope: 'direct',
        participants: [
          {
            id: `call-${friend.id}`,
            name: friend.name,
            email: friend.email,
            avatar: friend.avatarUrl,
            initials: initials || undefined,
          },
        ],
      }
    );
    showToast(`Calling ${friend.name}...`);
  };

  const openFriendMessage = (friend: FriendProfile) => {
    const items = backendInbox ?? state.inbox;
    const match = items.find(
      (item) =>
        !item.isGroup &&
        (item.senderUserId === friend.id ||
          item.senderName.toLowerCase() === friend.name.toLowerCase() ||
          item.senderName.toLowerCase() === friend.username.toLowerCase())
    );
    if (match) {
      setInboxFocus(match.id);
      navigate('inbox');
      return;
    }
    setInboxFocus(friend.name);
    navigate('inbox');
    if (!backend.enabled) return;
    // Legacy friendships may predate the shared DM thread: create it on demand
    // so "Message" always opens a usable conversation.
    void (async () => {
      const result = await backend.actions.ensureDirectThread(friend.id);
      const threadId = result.threadId ?? '';
      if (threadId) setInboxFocus(threadId);
      requestLiveRefresh();
      if (!threadId) {
        showToast(result.message || 'Could not open the conversation.');
      }
    })();
  };

  const endActiveCall = (endForAll = false) => {
    const voiceZoneId = state.activeCallKey.startsWith('voice-')
      ? state.activeCallKey.slice('voice-'.length)
      : null;
    // Ending a party call also leaves the party (membership + overlay), and
    // lands on the party hub instead of the dashboard.
    const isPartyCall =
      Boolean(state.activePartyExternalId) &&
      state.activeCallKey === state.activePartyExternalId;
    if (backend.enabled && state.activeCallKey) {
      if (isPartyCall && state.activePartyExternalId) {
        void leavePartyAction(partyActor(), state.activePartyExternalId);
      } else {
        backend.actions.endCall(state.activeCallKey, callCaller, endForAll);
      }
      backend.actions.setActiveCall(null);
    }
    if (backend.enabled && voiceZoneId) {
      backend.actions.leaveVoiceChannel(voiceZoneId, callCaller);
    }
    // Only an explicit End/Leave tears down the global engine. Navigation and
    // visibility changes deliberately do not call this.
    callEngine.endSession();
    webRTCConfigRequestRef.current += 1;
    setWebRTCConfig(null);
    if (callReturnScreenRef.current === 'direct-call') logCallToInbox();
    setState((prev) => ({
      ...prev,
      activeCallKey: '',
      activeCallRoom: '',
      activeCallParticipants: [],
      activePartyExternalId: isPartyCall ? '' : prev.activePartyExternalId,
    }));
    navigate(isPartyCall ? 'party' : 'dashboard');
    showToast(
      isPartyCall
        ? 'Left the party.'
        : endForAll
          ? 'Ended the call for everyone.'
          : 'Left the call.'
    );
  };

  // PiP's End button runs this exact host cleanup instead of stopping media
  // inside the floating window.
  const registerEndCall = callEngine.registerEndCall;
  useEffect(() => {
    registerEndCall(() => endActiveCall(false));
  }, [registerEndCall, endActiveCall]);

  // When the other side ends the call, the backend flips status to 'ended'.
  // Propagate that to the local call engine so media stops on both sides.
  useEffect(() => {
    if (!backend.enabled || !state.activeCallKey) return;
    if (backend.activeCall?.status === 'ended') {
      endActiveCall(true);
    }
  }, [backend.enabled, backend.activeCall?.status, state.activeCallKey, endActiveCall]);

  // --- Party sessions (persistent overlay + dedicated room) ---
  const partyActor = (): PartyActor => ({
    name: state.settings.displayName,
    email: currentUserEmail ?? undefined,
  });

  /**
   * Opens a party's media session. Membership was already added server-side
   * (parties.joinParty); this only wires the existing global call pipeline —
   * activeCallKey drives the WebRTC config load and the engine feed, so the
   * session survives navigation exactly like a regular call.
   */
  const handleJoinParty = (partyId: string, title: string) => {
    if (!partyId) return;
    primeCallAudio();
    callReturnScreenRef.current = 'party-room';
    setState((prev) => ({
      ...prev,
      activeCallRoom: title,
      activeCallKind: 'video',
      activeCallParticipants: [],
      activeCallKey: partyId,
      activePartyExternalId: partyId,
      activeScreen: 'party-room',
    }));
    if (backend.enabled) backend.actions.setActiveCall(partyId);
    const nextPath = screenPath('party-room', { partyId });
    if (pathname !== nextPath) navigateUrl(nextPath);
  };

  const teardownPartySession = () => {
    // Only an explicit Leave/End tears down the engine; navigation never does.
    callEngine.endSession();
    webRTCConfigRequestRef.current += 1;
    setWebRTCConfig(null);
    setState((prev) => ({
      ...prev,
      activeCallKey: '',
      activeCallRoom: '',
      activeCallParticipants: [],
      activePartyExternalId: '',
    }));
  };

  const handleLeaveParty = async () => {
    const partyId = state.activePartyExternalId;
    if (!partyId) return;
    if (backend.enabled) {
      const result = await leavePartyAction(partyActor(), partyId);
      if (!result.ok) {
        showToast(result.message);
        return;
      }
      backend.actions.setActiveCall(null);
    }
    teardownPartySession();
    navigate('party');
    showToast('Left the party.');
  };

  const handleEndParty = async () => {
    const partyId = state.activePartyExternalId;
    if (!partyId) return;
    if (backend.enabled) {
      const result = await endPartyAction(partyActor(), partyId);
      if (!result.ok) {
        showToast(result.message);
        return;
      }
      backend.actions.setActiveCall(null);
    }
    teardownPartySession();
    navigate('party');
    showToast('Party ended.');
  };

  // Party presence heartbeat while a session is live. App never unmounts in
  // the workspace, so the beat survives navigation like the call itself.
  useEffect(() => {
    const partyId = state.activePartyExternalId;
    if (!backend.enabled || !partyId) return;
    const beat = () => {
      void heartbeatPartyAction(
        { name: state.settings.displayName, email: currentUserEmail ?? undefined },
        partyId
      );
    };
    beat();
    const timer = window.setInterval(beat, PARTY_PRESENCE_HEARTBEAT_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') beat();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend.enabled, state.activePartyExternalId]);

  const activeVoiceZoneId = state.activeCallKey.startsWith('voice-')
    ? state.activeCallKey.slice('voice-'.length)
    : null;

  const handleJoinVoiceChannel = (zone: ZoneItem) => {
    if (!backend.enabled) {
      showToast('Voice channels need a live Supabase backend.');
      return;
    }
    primeCallAudio();
    const clientKey = `voice-${zone.id}`;
    backend.actions.joinVoiceChannel(zone.id, callCaller, clientKey, zone.name);
    backend.actions.setActiveCall(clientKey);
    setState((prev) => ({
      ...prev,
      activeCallRoom: `${zone.name} · Voice`,
      activeCallKind: 'voice',
      activeCallParticipants: [],
      activeCallKey: clientKey,
      activeScreen: 'video-call',
    }));
    callReturnScreenRef.current = 'video-call';
    const nextPath = screenPath('video-call');
    if (pathname !== nextPath) navigateUrl(nextPath);
    showToast(`Joining ${zone.name}…`);
  };

  const handleLeaveVoiceChannel = (zone: ZoneItem) => {
    if (backend.enabled) {
      backend.actions.leaveVoiceChannel(zone.id, callCaller);
    }
    if (state.activeCallKey === `voice-${zone.id}`) {
      endActiveCall(false);
    } else {
      showToast(`Left ${zone.name} voice.`);
    }
  };

  // Voice-channel presence TTL is 60s server-side; heartbeat well inside it.
  useEffect(() => {
    if (!backend.enabled || !activeVoiceZoneId) return;
    backend.actions.heartbeatVoiceChannel(activeVoiceZoneId, {
      name: state.settings.displayName,
      email: currentUserEmail ?? undefined,
    });
    const timer = window.setInterval(() => {
      backend.actions.heartbeatVoiceChannel(activeVoiceZoneId, {
        name: state.settings.displayName,
        email: currentUserEmail ?? undefined,
      });
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [
    activeVoiceZoneId,
    backend.enabled,
    currentUserEmail,
    state.settings.displayName,
  ]);

  // --- Inbox message actions (edit / delete / resend) ---
  const handleEditInboxMessage = (threadId: string, messageId: string, text: string) => {
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((thread) =>
        thread.id !== threadId
          ? thread
          : thread.detailId === messageId
          ? { ...thread, detailText: text, detailEdited: true }
          : {
              ...thread,
              replies: thread.replies.map((reply) =>
                reply.id === messageId ? { ...reply, text, edited: true } : reply
              ),
            }
      ),
    }));
    if (backend.enabled) {
      backend.actions.editInboxMessage(messageId, state.settings.displayName, text);
    }
    showToast('Message edited.');
  };

  const handleDeleteInboxMessage = (threadId: string, messageId: string) => {
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((thread) =>
        thread.id !== threadId
          ? thread
          : thread.detailId === messageId
          ? { ...thread, detailText: '', detailDeleted: true }
          : {
              ...thread,
              replies: thread.replies.map((reply) =>
                reply.id === messageId ? { ...reply, text: '', deleted: true } : reply
              ),
            }
      ),
    }));
    if (backend.enabled) {
      backend.actions.deleteInboxMessage(messageId, state.settings.displayName);
    }
    showToast('Message deleted.');
  };

  const handleSendAttachment = async (threadId: string, draft: AttachmentDraft) => {
    const authorName = state.settings.displayName;
    const file = 'file' in draft ? draft.file : null;
    const sourceUrl = 'file' in draft ? null : draft.url;
    const sourceName = 'file' in draft ? null : draft.name;
    const durationSec = 'file' in draft ? draft.durationSec : undefined;
    const objectUrl = file ? URL.createObjectURL(file) : sourceUrl ?? '';
    const name = file
      ? file.name || (draft.kind === 'audio' ? 'Voice note' : 'Attachment')
      : sourceName ?? 'Attachment';
    const reply = {
      id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      author: authorName,
      authorUserId: currentUserId,
      text: '',
      timestamp: 'Just now',
      createdAt: Date.now(),
      attachment: {
        kind: draft.kind,
        url: objectUrl,
        name,
        size: file?.size,
        mimeType: file?.type,
        durationSec,
      },
    };
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((thread) =>
        thread.id === threadId
          ? { ...thread, summary: name, replies: [...thread.replies, reply] }
          : thread
      ),
    }));

    if (!backend.enabled) return;
    try {
      if (file) {
        // Storage first, so the URL survives a reload.
        const stored = await backend.actions.uploadInboxAttachment(file);
        await backend.actions.sendInboxMessage(threadId, authorName, '', undefined, {
          kind: draft.kind,
          name,
          size: file.size,
          mimeType: file.type,
          durationSec,
          url: stored ? undefined : objectUrl,
          storageId: stored?.storageId,
        });
      } else {
        await backend.actions.sendInboxMessage(threadId, authorName, '', undefined, {
          kind: draft.kind,
          name,
          url: sourceUrl ?? '',
        });
      }
      requestLiveRefresh();
    } catch (error) {
      showToast(
        `Could not send attachment: ${error instanceof Error ? error.message : 'request failed'}`
      );
    }
  };

  const handleResendInboxMessage = (threadId: string, messageId: string) => {
    const thread = state.inbox.find((item) => item.id === threadId);
    if (!thread) return;
    const reply =
      thread.detailId === messageId
        ? {
            text: thread.detailText,
            replyTo: thread.detailReplyTo,
          }
        : thread.replies.find((item) => item.id === messageId);
    if (!reply || !reply.text.trim()) return;
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox.map((item) =>
        item.id !== threadId
          ? item
          : {
              ...item,
              replies: item.replies.map((entry) =>
                entry.id === messageId ? { ...entry, pending: false, failed: false } : entry
              ),
            }
      ),
    }));
    if (backend.enabled) {
      backend.actions.sendInboxMessage(
        threadId,
        state.settings.displayName,
        reply.text,
        reply.replyTo?.id
      );
    }
    showToast('Message resent.');
  };

  // --- Changeable Image Handlers ---
  const openAvatarPicker = () => {
    setImagePicker({
      title: 'Change Profile Avatar',
      currentSrc: userAvatar,
      defaultSrc: IMAGES.avatarDefault,
      category: 'avatar',
      aspect: 'avatar',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          settings: { ...prev.settings, avatarUrl: nextSrc },
          adminUsers: prev.adminUsers.map((u) =>
            u.id === 'u1' ? { ...u, avatar: nextSrc } : u
          ),
          messages: prev.messages.map((m) =>
            m.authorName === prev.settings.displayName ? { ...m, authorAvatar: nextSrc } : m
          ),
        }));
        if (backend.enabled) backend.actions.updateAvatar(nextSrc);
        showToast('Profile avatar updated!');
      },
    });
  };

  const openZoneImagePicker = (zoneId: string) => {
    const zone = state.zones.find((z) => z.id === zoneId) || activeZone;
    setImagePicker({
      title: `Change ${zone.name} Zone Image`,
      currentSrc: resolveCustomImage(zone.bannerImage, IMAGES.hashtag3d),
      defaultSrc: IMAGES.hashtag3d,
      category: 'banner',
      aspect: 'square',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          zones: prev.zones.map((z) =>
            z.id === zone.id ? { ...z, bannerImage: nextSrc } : z
          ),
        }));
        showToast(`Updated ${zone.name} zone image!`);
      },
    });
  };

  const openPartyImagePicker = () => {
    setImagePicker({
      title: 'Change Party Card Artwork',
      currentSrc: resolveCustomImage(state.customImages.partyCard, IMAGES.parties3d),
      defaultSrc: IMAGES.parties3d,
      category: 'banner',
      aspect: 'wide',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          customImages: { ...prev.customImages, partyCard: nextSrc },
        }));
        showToast('Party card artwork updated!');
      },
    });
  };

  const openAttachImagePicker = (channelId: string) => {
    setImagePicker({
      title: 'Share Image in Channel',
      currentSrc: IMAGES.streamFeaturedCyber,
      category: 'all',
      aspect: 'wide',
      onApply: (nextSrc) => {
        handleSendMessage(channelId, 'Shared an image', nextSrc);
        showToast('Image posted to channel!');
      },
    });
  };

  const openCrewImagePicker = (crewId: string) => {
    const crew = state.crews.find((c) => c.id === crewId);
    if (!crew) return;
    setImagePicker({
      title: `Change ${crew.name} Cover`,
      currentSrc: crew.image,
      category: 'banner',
      aspect: 'wide',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          crews: prev.crews.map((c) => (c.id === crewId ? { ...c, image: nextSrc } : c)),
        }));
        showToast(`Updated ${crew.name} cover image!`);
      },
    });
  };

  const openFeaturedStreamImagePicker = () => {
    setImagePicker({
      title: 'Change Featured Stream Cover',
      currentSrc: resolveCustomImage(
        state.customImages.featuredStream,
        IMAGES.streamFeaturedCyber
      ),
      defaultSrc: IMAGES.streamFeaturedCyber,
      category: 'banner',
      aspect: 'wide',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          customImages: { ...prev.customImages, featuredStream: nextSrc },
        }));
        showToast('Featured stream cover updated!');
      },
    });
  };

  const openReplayThumbnailPicker = (replayId: string) => {
    const clip = state.replays.find((r) => r.id === replayId);
    if (!clip) return;
    const defaultClip = INITIAL_REPLAYS.find((r) => r.id === replayId) || { id: '', title: 'No clip', thumbnail: '/src/assets/images/avatar_default.jpg' };
    setImagePicker({
      title: `Change "${clip.title}" Cover`,
      currentSrc: clip.thumbnail,
      defaultSrc: defaultClip?.thumbnail,
      category: 'banner',
      aspect: 'wide',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          replays: prev.replays.map((r) =>
            r.id === replayId ? { ...r, thumbnail: nextSrc } : r
          ),
        }));
        showToast('Replay thumbnail updated!');
      },
    });
  };


  const openTrackCoverPicker = (trackId: string) => {
    const track = state.musicTracks.find((t) => t.id === trackId);
    if (!track) return;
    const defaultCover =
      INITIAL_MUSIC_TRACKS.find((t) => t.id === trackId)?.coverImage ||
      VIBE_DEFAULT_COVERS[track.vibe];
    setImagePicker({
      title: `Change "${track.title}" Album Cover`,
      currentSrc: track.coverImage,
      defaultSrc: defaultCover,
      category: 'banner',
      aspect: 'square',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          musicTracks: prev.musicTracks.map((t) =>
            t.id === trackId ? { ...t, coverImage: nextSrc } : t
          ),
        }));
        showToast(`Updated album cover for "${track.title}"!`);
      },
    });
  };

  const handleShareTrackToZone = (track: MusicTrack) => {
    handleSendMessage(
      'general',
      `🎵 Now spinning "${track.title}" by ${track.artist} in WryxHub Music Lounge! Tune in with the squad.`,
      track.coverImage
    );
    showToast(`Shared "${track.title}" to #${activeZone.name}!`);
  };

  const openModCount =
    state.safetyQueue.length + state.modReports.filter((r) => !r.resolved).length;

  const screenLabel =
    isAdminScreen
      ? 'Admin console'
      : state.activeScreen === 'dev-zone'
      ? 'Dev Zone'
      : state.activeScreen === 'design-zone'
      ? 'Design Zone'
      : activeZone?.name
      ? `${activeZone.name} zone`
      : 'Workspace';

  // Every signed-in account (Google/Discord/Clerk/local) must choose a unique
  // @gamertag before the workspace unlocks. Checking the auth username rather
  // than only the live profile keeps the gate even while Supabase is loading or
  // unavailable; `claimedUsername` hides it immediately once the claim succeeds.
  const needsUsernameGate = Boolean(user) && !hasAccountUsername && !claimedUsername;

  return (
    <MotionConfig reducedMotion="user">
      <AvatarDirectoryProvider profiles={avatarProfiles}>
      <div className="workspace-theme-scope min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AppShell
        zones={state.zones}
        activeZoneId={state.activeZoneId}
        activeScreen={state.activeScreen}
        settings={state.settings}
        activeTrack={activeTrack}
        isMusicPlaying={isMusicPlaying}
        unreadInboxCount={unreadInboxCount}
        friendRequestCount={backend.friendRequestsLive?.incoming.length ?? 0}
        viewerUserId={backend.viewerProfile?.userId}
        isAdminScreen={isAdminScreen}
        openModCount={openModCount}
        adminUsersCount={state.adminUsers.length}
        mobileNavOpen={mobileNavOpen}
        onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
        mobileZonesOpen={mobileZonesOpen}
        onToggleMobileZones={() => setMobileZonesOpen((prev) => !prev)}
        onSelectZone={selectZone}
        onNavigate={navigate}
        onOpenCreateZone={() => setModal('create-zone')}
        onOpenManageZones={() => setModal('manage-zones')}
        onChangeStatus={handleChangeStatus}
        onSignOut={handleSignOut}
        onToggleMusicPlay={handleToggleMusicPlay}
        onNextMusicTrack={() => handleAdvanceTrack(false)}
      >
        <ScreenErrorBoundary screen={screenLabel}>
          <Suspense fallback={<ScreenLoading />}>
        {state.activeScreen === 'dashboard' && activeZone.slug === 'study' && (
          <StudyZoneView
            userName={state.settings.displayName}
            userAvatar={userAvatar}
          />
        )}

        {state.activeScreen === 'dashboard' && activeZone.slug !== 'study' && (
          <DashboardView
            activeZone={activeZone}
            partyCardImage={state.customImages.partyCard}
            messages={state.messages}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            userSettings={state.settings}
            onSendMessage={(ch, text) => handleSendMessage(ch, text)}
            onAttachImage={openAttachImagePicker}
            onChangeZoneImage={openZoneImagePicker}
            onChangePartyImage={openPartyImagePicker}
            onToggleReaction={handleToggleReaction}
            onStartMeeting={() => handleStartCall(`${activeZone.name} · Arena Sync`)}
            onOpenCreateParty={() => setModal('create-party')}
            onOpenMeetingDetails={() => setModal('meeting-details')}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'overview' && (
          <OverviewView
            userAvatar={userAvatar}
            friendsCount={backend.friendList?.length ?? 0}
            onlineFriendsCount={
              backend.friendList?.filter((friend) => isUserOnline(friend)).length ?? 0
            }
            pendingRequestCount={incomingFriendRequests.length}
            incomingRequests={incomingFriendRequests}
            suggestions={backend.friendSuggestions ?? []}
            backendEnabled={backend.enabled}
            onSendFriendRequest={(input) => backend.actions.sendFriendRequest(input)}
            onRespondRequest={(requestId, action) =>
              backend.actions.respondToFriendRequest(requestId, action)
            }
            unreadInboxCount={unreadInboxCount}
            zones={state.zones}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onOpenCreateParty={() => setModal('create-party')}
            onStartMeeting={() => handleStartCall('General · Arena Sync')}
            onSelectZone={selectZone}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'inbox' && (
          <InboxView
            items={backendInbox ?? state.inbox}
            friends={backend.friendList ?? []}
            enforceFriendGate={backend.enabled}
            currentUserName={state.settings.displayName}
            currentUserId={currentUserId}
            currentUserAvatar={userAvatar}
            onMarkRead={(id) => {
              setState((prev) => ({
                ...prev,
                inbox: prev.inbox.map((i) => (i.id === id ? { ...i, unread: false } : i)),
              }));
              if (backend.enabled) backend.actions.markInboxRead(id);
            }}
            onToggleMute={(id, muted) => {
              if (backend.enabled) backend.actions.setInboxMuted(id, muted);
            }}
            onCall={(target, kind) => {
              primeCallAudio();
              const directFriend = target.isGroup
                ? undefined
                : (backend.friendList ?? []).find(
                    (friend) =>
                      (target.senderUserId && friend.id === target.senderUserId) ||
                      friend.name.toLowerCase() === target.senderName.toLowerCase() ||
                      friend.username.toLowerCase() === target.senderName.toLowerCase()
                  );
              if (!target.isGroup && backend.enabled && !directFriend) {
                showToast('Accept friend request first to message or call');
                return;
              }
              const participants: CallParticipant[] = target.isGroup
                ? (target.members ?? []).map((member, index) => ({
                    id: `call-${target.id}-${index}`,
                    name: member.name,
                    avatar: member.avatar,
                    initials: member.initials,
                  }))
                : [
                    {
                      id: `call-${target.id}`,
                      name: target.senderName,
                      email: directFriend?.email,
                      avatar: target.senderAvatar ?? directFriend?.avatarUrl,
                      initials: target.senderInitials,
                    },
                  ];
              handleStartCall(
                `${target.senderName} · ${kind === 'video' ? 'Video' : 'Voice'} Call`,
                {
                  kind,
                  participants,
                  threadId: target.id,
                  scope: target.isGroup ? 'clan' : 'direct',
                }
              );
            }}
            onReply={(id, text, replyTo) => {
              const authorName = state.settings.displayName;
              setState((prev) => ({
                ...prev,
                inbox: prev.inbox.map((i) =>
                  i.id === id
                    ? {
                        ...i,
                        unread: false,
                        summary: text,
                        replies: [
                          ...i.replies,
                          {
                            id: `rep-${Date.now()}`,
                            author: authorName,
                            authorUserId: currentUserId,
                            text,
                            timestamp: 'Just now',
                            createdAt: Date.now(),
                            replyTo,
                          },
                        ],
                      }
                    : i
                ),
              }));
              if (!backend.enabled) {
                showToast('Reply sent!');
                return;
              }
              void backend.actions
                .sendInboxMessage(id, authorName, text, replyTo?.id)
                .then(() => {
                  requestLiveRefresh();
                  showToast('Reply sent!');
                })
                .catch((error) => {
                  showToast(
                    `Message not sent: ${error instanceof Error ? error.message : 'request failed'}`
                  );
                });
            }}
            onSendAttachment={handleSendAttachment}
            onEditMessage={handleEditInboxMessage}
            onDeleteMessage={handleDeleteInboxMessage}
            onResendMessage={handleResendInboxMessage}
            onShowToast={showToast}
            zones={state.zones}
            voicePresence={backend.voicePresence}
            activeVoiceZoneId={activeVoiceZoneId}
            onJoinVoiceChannel={handleJoinVoiceChannel}
            onLeaveVoiceChannel={handleLeaveVoiceChannel}
            onCreateClan={() => setModal('create-crew')}
            onActiveThreadChange={(threadId) => {
              activeInboxThreadIdRef.current = threadId;
            }}
            focusKey={inboxFocus}
          />
        )}

        {state.activeScreen === 'friends' && (
          <FriendsView
            friends={backend.friendList ?? []}
            incoming={backend.friendRequestsLive?.incoming ?? []}
            outgoing={backend.friendRequestsLive?.outgoing ?? []}
            suggestions={backend.friendSuggestions ?? []}
            backendEnabled={backend.enabled}
            currentUsername={
              backend.viewerProfile?.username || state.settings.handle.replace(/^@/, '')
            }
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onSendFriendRequest={(input) => backend.actions.sendFriendRequest(input)}
            onRespondRequest={(requestId, action) =>
              backend.actions.respondToFriendRequest(requestId, action)
            }
            onRemoveFriend={(friendId) => backend.actions.removeFriend(friendId)}
            onMessageFriend={openFriendMessage}
            onVoiceCall={(friend) => handleStartFriendCall(friend, 'voice')}
            onVideoCall={(friend) => handleStartFriendCall(friend, 'video')}
            onStartMeeting={() => handleStartCall('Friends · Voice Lobby')}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'discover' && (
          <DiscoverView
            crews={state.crews}
            creators={state.creators}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onToggleJoinCrew={(crewId) => {
              const target = state.crews.find((c) => c.id === crewId);
              if (!backend.enabled) {
                showToast('Crews need a live Supabase backend.');
                return;
              }
              if (!target) return;
              void (async () => {
                const result = target.joined
                  ? await backend.actions.leaveCrew(crewId)
                  : await backend.actions.joinCrew(crewId);
                showToast(result.message);
              })();
            }}
            onToggleFollowCreator={(creatorId) => {
              setState((prev) => ({
                ...prev,
                creators: prev.creators.map((c) =>
                  c.id === creatorId ? { ...c, following: !c.following } : c
                ),
              }));
            }}
            onChangeCrewImage={openCrewImagePicker}
            onCreateCrew={() => setModal('create-crew')}
            friendSuggestions={backend.friendSuggestions ?? []}
            onAddSuggestedFriend={async (friend) => {
              const result = await backend.actions.sendFriendRequest({ targetUserId: friend.id });
              showToast(result.message);
              return result;
            }}
            onStartMeeting={() => handleStartCall('Discover Squad Lobby')}
            onNavigate={navigate}
          />
        )}

        {state.activeScreen === 'party' && (
          <PartyHubView
            userAvatar={userAvatar}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenParty={handleJoinParty}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'party-room' &&
          (state.activePartyExternalId ? (
            <PartyRoomView
              partyId={state.activePartyExternalId}
              webRTCConfig={webRTCConfig}
              mediaJoined={
                state.activeCallKey === state.activePartyExternalId &&
                Boolean(webRTCConfig?.configured)
              }
              participants={callParticipants}
              caller={callCaller}
              onJoinMedia={handleJoinParty}
              onLeave={() => void handleLeaveParty()}
              onEndParty={() => void handleEndParty()}
              onNavigate={navigate}
              onShowToast={showToast}
            />
          ) : (
            <div className="h-full flex items-center justify-center">
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Opening party…
              </span>
            </div>
          ))}

        {state.activeScreen === 'streams' && (
          <StreamsLibraryView
            replays={state.replays}
            featuredStreamImage={state.customImages.featuredStream}
            userAvatar={userAvatar}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onOpenReplay={(replayId) => {
              setState((prev) => ({
                ...prev,
                activeReplayId: replayId,
                activeScreen: 'replay-player',
              }));
              if (pathname !== `/streams/${replayId}`) navigateUrl(`/streams/${replayId}`);
            }}
            onChangeFeaturedStreamImage={openFeaturedStreamImagePicker}
            onChangeReplayThumbnail={openReplayThumbnailPicker}
            onStartMeeting={() => handleStartCall('Cyber-Arena Finals — Live')}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'music' && activeTrack && (
          <MusicView
            tracks={state.musicTracks}
            activeTrack={activeTrack}
            isPlaying={isMusicPlaying}
            currentTimeSec={musicTimeSec}
            queueIds={state.musicQueueIds}
            shuffle={state.musicShuffle}
            repeat={state.musicRepeat}
            volume={state.musicVolume}
            muted={musicMuted}
            eqPreset={state.musicEq}
            squadSync={state.musicSquadSync}
            activeZoneName={activeZone.name}
            userSettings={state.settings}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onSelectTrack={handleSelectTrack}
            onTogglePlay={handleToggleMusicPlay}
            onNextTrack={() => handleAdvanceTrack(false)}
            onPrevTrack={handlePrevTrack}
            onSeek={handleSeekMusic}
            onToggleShuffle={() => {
              setState((prev) => ({ ...prev, musicShuffle: !prev.musicShuffle }));
              showToast(state.musicShuffle ? 'Shuffle disabled' : 'Shuffle enabled');
            }}
            onCycleRepeat={() => {
              const nextMode = cycleRepeatMode(state.musicRepeat);
              setState((prev) => ({ ...prev, musicRepeat: nextMode }));
              showToast(
                nextMode === 'off'
                  ? 'Repeat off'
                  : nextMode === 'all'
                  ? 'Repeating playlist'
                  : 'Repeating current track'
              );
            }}
            onVolumeChange={(vol) => {
              setMusicMuted(false);
              setState((prev) => ({ ...prev, musicVolume: vol }));
            }}
            onToggleMute={() => setMusicMuted((prev) => !prev)}
            onChangeEq={(preset) => {
              setState((prev) => ({ ...prev, musicEq: preset }));
              showToast(`Equalizer preset: ${preset.toUpperCase()}`);
            }}
            onToggleSquadSync={() => {
              setState((prev) => ({ ...prev, musicSquadSync: !prev.musicSquadSync }));
              showToast(
                state.musicSquadSync
                  ? 'Switched to Solo Listening Mode'
                  : 'Squad Listening Room synced!'
              );
            }}
            onToggleLike={handleToggleTrackLike}
            onToggleQueue={handleToggleTrackQueue}
            onClearQueue={() => {
              setState((prev) => ({ ...prev, musicQueueIds: [] }));
              showToast('Cleared Up Next queue.');
            }}
            onAddTrack={handleAddMusicTrack}
            onPlayNextTrack={handlePlayNextQueueTrack}
            onRemoveFromQueue={handleRemoveQueueTrack}
            onMoveQueue={handleMoveQueueTrack}
            onOpenDiscover={() => navigate('music-discover')}
            onOpenLibrary={() => navigate('music-library')}
            isLibraryTrackLiked={(id) => musicLikesLive.some((row) => row.id === id)}
            onToggleJamendoLike={handleToggleJamendoTrackLike}
            onAddJamendoToPlaylist={(track) =>
              handleAddToPlaylistRequest(snapshotFromDisplay(displayFromJamendo(track)))
            }
            onOpenMusicArtist={openMusicArtist}
            onOpenMusicAlbum={openMusicAlbum}
            onChangeTrackCover={openTrackCoverPicker}
            onShareTrackToZone={handleShareTrackToZone}
            onStartMeeting={() => handleStartCall('Music Lounge · Listening Party')}
            onNavigate={navigate}
          />
        )}

        {(state.activeScreen === 'music-discover' ||
          state.activeScreen === 'music-artist' ||
          state.activeScreen === 'music-album' ||
          state.activeScreen === 'music-library') && (
          <MusicDiscoveryView
            mode={
              state.activeScreen === 'music-artist'
                ? 'artist'
                : state.activeScreen === 'music-album'
                ? 'album'
                : state.activeScreen === 'music-library'
                ? 'library'
                : 'discover'
            }
            artistId={activeArtistId}
            albumId={activeAlbumId}
            likedTracks={musicLikesLive}
            playlists={musicPlaylistsLive}
            libraryBackedByConvex={backend.enabled}
            activeTrackId={activeTrack?.id}
            isPlaying={isMusicPlaying}
            userSettings={state.settings}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onStartMeeting={() => handleStartCall('Music Discovery · Listening Party')}
            onNavigate={navigate}
            onOpenDiscover={() => navigate('music-discover')}
            onOpenLibrary={() => navigate('music-library')}
            onOpenArtist={openMusicArtist}
            onOpenAlbum={openMusicAlbum}
            onPlayTrack={handlePlayDisplayTrack}
            onPlayNext={handlePlayNextDisplayTrack}
            onToggleLike={handleToggleDisplayLike}
            onAddToPlaylist={handleAddToPlaylistRequest}
            onCreatePlaylist={handleCreateMusicPlaylist}
            onUpdatePlaylist={handleUpdateMusicPlaylist}
            onDeletePlaylist={handleDeleteMusicPlaylist}
            onRemoveFromPlaylist={handleRemoveMusicPlaylistTrack}
          />
        )}

        {state.activeScreen === 'replay-player' && (
          <ReplayPlayerView
            clip={activeReplay}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onStartMeeting={() => handleStartCall('Replay Watch Party')}
            onNavigate={navigate}
            onToggleFire={(clipId) =>
              setState((prev) => ({
                ...prev,
                replays: prev.replays.map((r) =>
                  r.id === clipId
                    ? { ...r, fired: !r.fired, fires: r.fired ? r.fires - 1 : r.fires + 1 }
                    : r
                ),
              }))
            }
            onToggleSave={(clipId) => {
              setState((prev) => ({
                ...prev,
                replays: prev.replays.map((r) =>
                  r.id === clipId ? { ...r, saved: !r.saved } : r
                ),
              }));
              showToast('Updated Replay Vault bookmarks.');
            }}
            onAddNote={(clipId, timestampSec, timestampLabel, text) => {
              setState((prev) => ({
                ...prev,
                replays: prev.replays.map((r) =>
                  r.id === clipId
                    ? {
                        ...r,
                        notes: [
                          ...r.notes,
                          {
                            id: `note-${Date.now()}`,
                            authorName: prev.settings.displayName,
                            authorAvatar: userAvatar,
                            timestampSec,
                            timestampLabel,
                            text,
                          },
                        ],
                      }
                    : r
                ),
              }));
              showToast(`Added reaction note at ${timestampLabel}`);
            }}
            onChangeThumbnail={openReplayThumbnailPicker}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'direct-call' && (
          <DirectCallView
            roomTitle={state.activeCallRoom}
            callKind={state.activeCallKind}
            participants={callParticipants}
            friends={backend.friendList ?? []}
            userSettings={state.settings}
            caller={callCaller}
            webRTCConfig={webRTCConfig}
            answered={callAnswered}
            remoteMessages={backend.activeCallMessages?.map((line) => ({
              id: line.id,
              authorName: line.authorName,
              avatar: line.authorAvatar,
              timestamp: line.timestamp,
              text: line.text,
            }))}
            onSendChat={(text) => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.sendCallMessage(state.activeCallKey, callCaller, text);
              }
            }}
            onMediaChange={(patch) => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.setCallMedia(state.activeCallKey, callCaller, patch);
              }
            }}
            onHeartbeat={() => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.heartbeatCall(state.activeCallKey, callCaller);
              }
            }}
            onCallJoined={() => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.joinCall(state.activeCallKey, callCaller);
              }
            }}
            onCopyInviteLink={() => {
              const link = `${window.location.origin}/call?room=${encodeURIComponent(
                state.activeCallKey
              )}`;
              void navigator.clipboard?.writeText(link).then(
                () => showToast('Call link copied.'),
                () => showToast('Could not copy the call link.')
              );
            }}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onEndCall={() => endActiveCall(false)}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'video-call' && (
          <VideoCallView
            roomTitle={state.activeCallRoom}
            callKind={state.activeCallKind}
            participants={callParticipants}
            userSettings={state.settings}
            callClientKey={state.activeCallKey}
            caller={callCaller}
            webRTCConfig={webRTCConfig}
            watchPartyEnabled={backend.enabled}
            watchParty={backend.watchParty ?? null}
            canControlWatchParty={
              !backend.watchParty || backend.watchParty.canControl
            }
            canEndForAll={backend.activeCall?.role === 'host'}
            remoteMessages={backend.activeCallMessages?.map((line) => ({
              id: line.id,
              authorName: line.authorName,
              avatar: line.authorAvatar,
              timestamp: line.timestamp,
              text: line.text,
            }))}
            onSendChat={(text) => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.sendCallMessage(state.activeCallKey, callCaller, text);
              }
            }}
            onMediaChange={(patch) => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.setCallMedia(state.activeCallKey, callCaller, patch);
                if (state.activeCallKey.startsWith('voice-')) {
                  backend.actions.setVoiceMedia(
                    state.activeCallKey.slice('voice-'.length),
                    callCaller,
                    patch
                  );
                }
              }
            }}
            onHeartbeat={() => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.heartbeatCall(state.activeCallKey, callCaller);
              }
            }}
            onCallJoined={() => {
              if (backend.enabled && state.activeCallKey) {
                backend.actions.joinCall(state.activeCallKey, callCaller);
              }
            }}
            onRefreshWebRTCConfig={loadWebRTCConfig}
            onCopyInviteLink={() => {
              const link = `${window.location.origin}/call?room=${encodeURIComponent(
                state.activeCallKey
              )}`;
              void navigator.clipboard?.writeText(link).then(
                () => showToast('Call link copied.'),
                () => showToast('Could not copy the call link.')
              );
            }}
            onStartWatchParty={(sourceUrl, sourceTitle) => {
              if (!backend.enabled || !state.activeCallKey) return Promise.resolve(false);
              return backend.actions.createWatchParty(
                state.activeCallKey,
                sourceUrl,
                sourceTitle,
                callCaller
              );
            }}
            onControlWatchParty={(patch) => {
              if (!backend.enabled || !state.activeCallKey) return Promise.resolve(false);
              return backend.actions.controlWatchParty(
                state.activeCallKey,
                patch,
                callCaller
              );
            }}
            onEndWatchParty={() => {
              if (!backend.enabled || !state.activeCallKey) return Promise.resolve(false);
              return backend.actions.endWatchParty(state.activeCallKey, callCaller);
            }}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onEndCall={() => endActiveCall(false)}
            onEndCallForAll={() => endActiveCall(true)}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

        {state.activeScreen === 'settings' && (
          <SettingsView
            settings={state.settings}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onUpdateSettings={(next) => setState((prev) => ({ ...prev, settings: next }))}
            onChangeAvatar={openAvatarPicker}
            onStartMeeting={() => handleStartCall('General · Arena Sync')}
            onNavigate={navigate}
            onShowToast={showToast}
            onSignOut={handleSignOut}
            userEmail={currentUserEmail}
          />
        )}

        {state.activeScreen === 'dev-zone' && (
          <div className="lg:col-span-2 min-w-0 min-h-0 flex flex-col">
            <DevZoneView onClose={quitDevZone} />
          </div>
        )}

        {state.activeScreen === 'design-zone' && (
          <div className="lg:col-span-2 min-w-0 min-h-0 flex flex-col">
            <DesignZoneView onClose={() => navigate('dashboard')} />
          </div>
        )}

        {isAdminScreen && (
          <AdminViews
            screen={
              state.activeScreen as
                | 'admin-overview'
                | 'admin-users'
                | 'admin-moderation'
                | 'admin-streams'
            }
            adminUsers={state.adminUsers}
            safetyQueue={state.safetyQueue}
            modReports={state.modReports}
            auditLogs={state.auditLogs}
            relays={state.relays}
            zones={state.zones}
            settings={state.settings}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onResolveSafetyItem={(id, actionLabel) => {
              setState((prev) => ({
                ...prev,
                safetyQueue: prev.safetyQueue.filter((q) => q.id !== id),
              }));
              showToast(`Action completed: ${actionLabel}`);
            }}
            onSaveUserRole={(userId, permissions, role) => {
              setState((prev) => ({
                ...prev,
                adminUsers: prev.adminUsers.map((u) =>
                  u.id === userId ? { ...u, permissions, role } : u
                ),
                auditLogs: [
                  {
                    id: `al-${Date.now()}`,
                    timestamp: new Date().toTimeString().slice(0, 8),
                    actor: prev.settings.handle.replace('@', ''),
                    event: `zone.role.updated (${role})`,
                    region: 'AP-South-1',
                  },
                  ...prev.auditLogs,
                ],
              }));
              showToast(`Saved role permissions (${role}).`);
            }}
            onInviteAdmin={(name, handle) => {
              const newAdmin: AdminUser = {
                id: `u-${Date.now()}`,
                name,
                handle,
                initials: name
                  .split(' ')
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase(),
                role: 'Moderator',
                zonesCount: 2,
                status: 'Active',
                permissions: {
                  manageLiveStreams: true,
                  timeoutMuteUsers: true,
                  approveNewZones: false,
                },
              };
              setState((prev) => ({
                ...prev,
                adminUsers: [...prev.adminUsers, newAdmin],
              }));
              showToast(`Invited ${name} as Moderator.`);
            }}
            onResolveModReport={(id, resolution) => {
              setState((prev) => ({
                ...prev,
                modReports: prev.modReports.map((r) =>
                  r.id === id ? { ...r, resolved: resolution } : r
                ),
              }));
              showToast(`Report resolved: ${resolution}`);
            }}
            onToggleZoneShield={(zoneId) => {
              setState((prev) => ({
                ...prev,
                zones: prev.zones.map((z) =>
                  z.id === zoneId ? { ...z, shieldOn: !(z.shieldOn !== false) } : z
                ),
              }));
              showToast('Updated zone Auto-Mod Shield setting.');
            }}
            onUpdateSettings={(next) => setState((prev) => ({ ...prev, settings: next }))}
            onTerminateRelay={(relayId) => {
              setState((prev) => ({
                ...prev,
                relays: prev.relays.map((r) =>
                  r.id === relayId ? { ...r, active: false } : r
                ),
                auditLogs: [
                  {
                    id: `al-${Date.now()}`,
                    timestamp: new Date().toTimeString().slice(0, 8),
                    actor: prev.settings.handle.replace('@', ''),
                    event: 'stream.relay.terminated',
                    region: 'AP-South-1',
                  },
                  ...prev.auditLogs,
                ],
              }));
              showToast('Stream relay terminated.');
            }}
            onOpenCreateZone={() => setModal('create-zone')}
            onNavigate={navigate}
            onShowToast={showToast}
          />
        )}

          </Suspense>
        </ScreenErrorBoundary>
      </AppShell>

        {/* CHOOSE UNIQUE USERNAME FOR NEW/UNFINISHED ACCOUNTS */}
        {needsUsernameGate && (
          <UsernameOnboardingModal
            name={state.settings.displayName || accountName}
            email={accountEmail}
            ownerKey={accountId}
            initialUsername={backend.viewerProfile?.username || claimedUsername}
            onClaim={async (username) => {
              const normalized = cleanUsername(username).toLowerCase();
              let result: FriendActionResult = {
                status: 'ok',
                message: `Username @${normalized} claimed`,
              };
              if (backend.enabled) {
                result = await backend.actions.claimUsername(normalized);
                if (result.status !== 'ok') return result;
              }
              const authResult = await setUsername(normalized);
              if (authResult && authResult.error) {
                return { status: 'error', message: authResult.error };
              }
              setClaimedUsername(normalized);
              setState((prev) => ({
                ...prev,
                settings: { ...prev.settings, handle: `@${normalized}` },
              }));
              showToast(result.message);
              return result;
            }}
          />
        )}

        {/* LIVE INCOMING FRIEND REQUEST BANNER */}
        {friendBanner && (
          <div
            role="status"
            className="fixed top-4 right-4 z-[95] w-80 p-gutter-md rounded-2xl bg-dark-surface-container-lowest clay-panel border border-dark-secondary/50 shadow-xl flex flex-col gap-gutter-sm"
          >
            <div className="flex items-start gap-gutter-sm">
              <span className="w-9 h-9 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center shrink-0">
                <Icon name="person_add" size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-label text-label-md text-dark-on-surface">
                  @{friendBanner.user.username} sent you a friend request
                </p>
                <p className="font-body text-body-sm text-dark-on-surface-variant truncate">
                  {friendBanner.user.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFriendBanner(null)}
                aria-label="Dismiss friend request"
                className="text-dark-on-surface-variant hover:text-dark-on-surface"
              >
                <Icon name="close" size={15} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  setFriendBanner(null);
                  void backend.actions
                    .respondToFriendRequest(friendBanner.id, 'decline')
                    .then((result) => showToast(result.message));
                }}
                className="py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface font-label text-label-sm"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => {
                  setFriendBanner(null);
                  void backend.actions
                    .respondToFriendRequest(friendBanner.id, 'accept')
                    .then((result) => showToast(result.message));
                }}
                className="py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
              >
                Accept
              </button>
            </div>
          </div>
        )}

        {/* GLOBAL INCOMING DM TOAST */}
        <IncomingMessageToast
          toast={incomingMsgToast}
          onOpen={(threadId) => {
            setIncomingMsgToast(null);
            setInboxFocus(threadId);
            navigate('inbox');
          }}
          onDismiss={() => setIncomingMsgToast(null)}
        />

        {/* INCOMING CALL POPUPS */}
        {backend.incomingCalls && backend.incomingCalls.length > 0 && (
          <IncomingCallPopup
            calls={backend.incomingCalls}
            onAccept={acceptIncomingCall}
            onDecline={declineIncomingCall}
            isAcceptPending={acceptPending}
          />
        )}

        {/* Persistent party overlay: lives above every workspace route, so
            navigating or minimizing never disconnects the party. */}
        {backend.enabled &&
          state.activePartyExternalId &&
          state.activeScreen !== 'party-room' && (
            <PartyOverlay
              partyId={state.activePartyExternalId}
              onExpand={() => {
                const partyId = state.activePartyExternalId;
                if (!partyId) return;
                setState((prev) => ({ ...prev, activeScreen: 'party-room' }));
                const nextPath = screenPath('party-room', { partyId });
                if (pathname !== nextPath) navigateUrl(nextPath);
              }}
              onLeave={() => void handleLeaveParty()}
              onEnd={() => void handleEndParty()}
            />
          )}

        {/* MODALS */}
        <AnimatePresence>
          {modal === 'create-zone' && (
            <CreateZoneModal
              zones={state.zones}
              onClose={() => setModal(null)}
              onCreate={handleCreateZone}
            />
          )}

          {modal === 'manage-zones' && (
            <ManageZonesModal
              zones={state.zones}
              activeZoneId={state.activeZoneId}
              currentUserEmail={currentUserEmail}
              onSelectZone={selectZone}
              onDeleteZone={handleDeleteZone}
              onUpdateZone={handleUpdateZone}
              onArchiveZone={handleArchiveZone}
              onClose={() => setModal(null)}
            />
          )}

          {modal === 'create-party' && (
            <CreatePartyModal
              onClose={() => setModal(null)}
              onCreate={async (input) => {
                if (!backend.enabled) {
                  return {
                    ok: false,
                    message: 'Parties need a live Supabase backend.',
                  };
                }
                const result = await createPartyAction(partyActor(), input);
                if (result.ok && result.externalId) {
                  setModal(null);
                  showToast('Party created.');
                  handleJoinParty(result.externalId, input.partyName);
                }
                return result;
              }}
            />
          )}

          {modal === 'meeting-details' && (
            <InfoActionModal
              title={`${activeZone.name} Voice Room`}
              body="Start or join a live WebRTC voice and screen-share room directly inside this zone."
              primaryLabel="Join Live Room"
              onPrimary={() => handleStartCall(`${activeZone.name} · Voice Room`)}
              onClose={() => setModal(null)}
            />
          )}

          {modal === 'create-crew' && (
            <CreateCrewModal
              onClose={() => setModal(null)}
              onCreate={async (input) => {
                const result = await backend.actions.createCrew(input);
                showToast(result.message);
                if (result.ok) navigate('discover');
                return result;
              }}
            />
          )}
        </AnimatePresence>

        {/* CHANGEABLE IMAGE PICKER MODAL */}
        <AnimatePresence>
          {imagePicker && (
            <ImagePickerModal
              request={imagePicker}
              onClose={() => setImagePicker(null)}
            />
          )}
        </AnimatePresence>

        {/* PLAYLIST PICKER MODAL */}
        <PlaylistPickerModal
          track={playlistPickerTrack}
          playlists={musicPlaylistsLive}
          storageNote={
            backend.enabled
              ? 'Liked songs and personal playlists are saved to your WryxHub account in the Supabase database.'
              : 'Local mode: liked songs and personal playlists are kept in this browser until a Supabase backend is connected.'
          }
          onClose={() => setPlaylistPickerTrack(null)}
          onAdd={handlePickerAdd}
          onCreateAndAdd={handleCreateAndAddToMusicPlaylist}
        />

        {/* TOAST BANNER */}
        <AnimatePresence>
          {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}
        </AnimatePresence>
      </div>
      </AvatarDirectoryProvider>
    </MotionConfig>
  );
}

function ToastBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 14, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      className="fixed bottom-5 right-5 z-50 flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-2xl bg-dark-surface-container clay-panel border border-dark-secondary/40 text-dark-on-surface"
    >
      <Icon name="check_circle" size={18} className="text-online shrink-0" />
      <span className="font-label text-label-md">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 text-dark-on-surface-variant hover:text-dark-on-surface"
      >
        <Icon name="close" size={16} />
      </button>
    </motion.div>
  );
}

export default App;
