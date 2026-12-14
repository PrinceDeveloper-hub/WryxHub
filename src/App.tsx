import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  IMAGES,
  INITIAL_ADMIN_USERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CREATORS,
  INITIAL_CREWS,
  INITIAL_INBOX,
  INITIAL_MESSAGES,
  INITIAL_MOD_REPORTS,
  INITIAL_MUSIC_TRACKS,
  INITIAL_RELAYS,
  INITIAL_REPLAYS,
  INITIAL_SAFETY_QUEUE,
  INITIAL_SETTINGS,
  INITIAL_ZONES,
} from './data/mockData';
import { STUDY_STARTER_MESSAGES, STUDY_STARTER_SEED_VERSION } from './data/studyStarter';
import {
  ActiveStreamRelay,
  AdminUser,
  AuditLogEntry,
  ChatMessage,
  CreatorProfile,
  CustomImageSlots,
  DiscoverCrew,
  InboxMessage,
  ModerationReport,
  MusicEqPreset,
  MusicRepeatMode,
  MusicTrack,
  MusicVibe,
  ReplayClip,
  SafetyQueueItem,
  UserSettings,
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
  DEMO_OWNER_EMAIL,
  canAccessZone,
  canManageZone,
  createZone,
  findZoneBySlug,
  normalizeZone,
  removeZoneMessages,
  validateZoneName,
  visibleZones,
  zoneActivityMessage,
} from './utils/zoneLogic';
import { useAuth } from './lib/auth';
import { resolveCustomImage } from './utils/imageLogic';
import {
  createCustomTrack,
  cycleRepeatMode,
  getNextTrackId,
  getPreviousTrackAction,
  toggleQueueTrack,
} from './utils/musicLogic';
import { wryxMusicEngine } from './utils/musicEngine';
import { LeftSidebar } from './components/LeftSidebar';
import { AdminLeftSidebar } from './components/AdminLeftSidebar';
import {
  CreatePartyModal,
  CreateZoneModal,
  CreateZonePayload,
  InfoActionModal,
  ManageZonesModal,
} from './components/Modals';
import { ImagePickerModal, ImagePickerRequest } from './components/ImagePickerModal';
import { Icon } from './components/Icon';
import { DashboardView } from './views/DashboardView';
import { OverviewView } from './views/OverviewView';
import { InboxView } from './views/InboxView';
import { DiscoverView } from './views/DiscoverView';
import { CrewView } from './views/CrewView';
import { StreamsLibraryView } from './views/StreamsLibraryView';
import { ReplayPlayerView } from './views/ReplayPlayerView';
import { VideoCallView } from './views/VideoCallView';
import { SettingsView } from './views/SettingsView';
import { AuthView } from './views/AuthView';
import { AdminViews } from './views/AdminViews';
import { MusicView } from './views/MusicView';
import { DevZoneView } from './views/DevZoneView';

const STORAGE_KEY = 'wryxhub_workspace_v3';

/** Makes message ids unique even when two sends share a millisecond. */
let localMessageSeq = 0;

/** Warns once instead of on every keystroke when storage cannot save. */
let storageWarningShown = false;

const ADMIN_PATH_SCREENS: Record<string, WorkspaceScreen> = {
  '/admin': 'admin-overview',
  '/admin/users': 'admin-users',
  '/admin/moderation': 'admin-moderation',
  '/admin/streams': 'admin-streams',
};

/** Keeps the address bar in step with the screen without a full reload. */
function syncUrl(path: string, mode: 'push' | 'replace' = 'push') {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === path) return;
  window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', path);
}

function zonePath(slug: string) {
  return `/app/zones/${encodeURIComponent(slug)}`;
}

/** Repairs zones saved by older builds and removes duplicate slugs. */
function normalizeZoneList(zones: ZoneItem[]): ZoneItem[] {
  const repaired: ZoneItem[] = [];
  for (const zone of zones) repaired.push(normalizeZone(zone, repaired));

  const used = new Set<string>();
  return repaired.map((zone) => {
    let slug = zone.slug;
    let suffix = 2;
    while (used.has(slug)) {
      slug = `${zone.slug}-${suffix}`;
      suffix += 1;
    }
    used.add(slug);
    return slug === zone.slug ? zone : { ...zone, slug };
  });
}

const VIBE_DEFAULT_COVERS: Record<MusicVibe, string> = {
  lofi: IMAGES.musicCoverLofi,
  synthwave: IMAGES.musicCoverSynthwave,
  raid: IMAGES.musicCoverRaid,
  ambient: IMAGES.musicCoverAmbient,
};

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
  /** Version of the Study starter thread already added to this workspace. */
  studyStarterSeedVersion: number;
}

/**
 * Drops messages that an older build marked as local Study samples. They were
 * never real activity, so they must not appear now that the labels are gone.
 */
function stripRetiredSampleMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.filter((message) => !(message as { isDemo?: boolean }).isDemo);
}

/**
 * Adds the Study starter thread once. It only appends missing ids, so real
 * messages and anything already in the workspace stay untouched.
 */
function withStudyStarters(state: PersistedState): PersistedState {
  if (state.studyStarterSeedVersion >= STUDY_STARTER_SEED_VERSION) return state;
  const knownIds = new Set(state.messages.map((message) => message.id));
  const additions = STUDY_STARTER_MESSAGES.filter((message) => !knownIds.has(message.id));
  return {
    ...state,
    messages: [...state.messages, ...additions],
    studyStarterSeedVersion: STUDY_STARTER_SEED_VERSION,
  };
}

function sanitizePersistedTracks(tracks?: MusicTrack[]): MusicTrack[] {
  if (!tracks?.length) return INITIAL_MUSIC_TRACKS;
  return tracks.map((t) =>
    t.audioUrl?.startsWith('blob:') ? { ...t, audioUrl: undefined } : t
  );
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const loadedTracks = sanitizePersistedTracks(parsed.musicTracks);
      const loadedMessages = stripRetiredSampleMessages(
        Array.isArray(parsed.messages) ? parsed.messages : []
      );
      const validActiveTrackId = loadedTracks.some((t) => t.id === parsed.activeTrackId)
        ? (parsed.activeTrackId as string)
        : loadedTracks[0].id;
      return {
        activeScreen: parsed.activeScreen || 'dashboard',
        activeZoneId: parsed.activeZoneId || 'general',
        activeReplayId: parsed.activeReplayId || 'rep-1',
        activeCallRoom: parsed.activeCallRoom || 'General · Arena Sync',
        zones: normalizeZoneList(parsed.zones?.length ? parsed.zones : INITIAL_ZONES),
        messages: loadedMessages.length ? loadedMessages : INITIAL_MESSAGES,
        inbox: parsed.inbox?.length ? parsed.inbox : INITIAL_INBOX,
        crews: parsed.crews?.length ? parsed.crews : INITIAL_CREWS,
        creators: parsed.creators?.length ? parsed.creators : INITIAL_CREATORS,
        replays: parsed.replays?.length ? parsed.replays : INITIAL_REPLAYS,
        adminUsers: parsed.adminUsers?.length ? parsed.adminUsers : INITIAL_ADMIN_USERS,
        safetyQueue: parsed.safetyQueue ?? INITIAL_SAFETY_QUEUE,
        modReports: parsed.modReports?.length ? parsed.modReports : INITIAL_MOD_REPORTS,
        auditLogs: parsed.auditLogs?.length ? parsed.auditLogs : INITIAL_AUDIT_LOGS,
        relays: parsed.relays?.length ? parsed.relays : INITIAL_RELAYS,
        settings: parsed.settings ? { ...INITIAL_SETTINGS, ...parsed.settings } : INITIAL_SETTINGS,
        customImages: parsed.customImages
          ? { ...DEFAULT_CUSTOM_IMAGES, ...parsed.customImages }
          : DEFAULT_CUSTOM_IMAGES,
        notificationCount:
          typeof parsed.notificationCount === 'number' ? parsed.notificationCount : 4,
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
        studyStarterSeedVersion:
          typeof parsed.studyStarterSeedVersion === 'number'
            ? parsed.studyStarterSeedVersion
            : 0,
      };
    }
  } catch {
    // Fallback to defaults if storage is unavailable
  }
  return {
    activeScreen: 'dashboard',
    activeZoneId: 'general',
    activeReplayId: 'rep-1',
    activeCallRoom: 'General · Arena Sync',
    zones: normalizeZoneList(INITIAL_ZONES),
    messages: INITIAL_MESSAGES,
    inbox: INITIAL_INBOX,
    crews: INITIAL_CREWS,
    creators: INITIAL_CREATORS,
    replays: INITIAL_REPLAYS,
    adminUsers: INITIAL_ADMIN_USERS,
    safetyQueue: INITIAL_SAFETY_QUEUE,
    modReports: INITIAL_MOD_REPORTS,
    auditLogs: INITIAL_AUDIT_LOGS,
    relays: INITIAL_RELAYS,
    settings: INITIAL_SETTINGS,
    customImages: DEFAULT_CUSTOM_IMAGES,
    notificationCount: 4,
    musicTracks: INITIAL_MUSIC_TRACKS,
    activeTrackId: INITIAL_MUSIC_TRACKS[0].id,
    musicQueueIds: [],
    musicShuffle: false,
    musicRepeat: 'all',
    musicVolume: 0.72,
    musicEq: 'flat',
    musicSquadSync: true,
    studyStarterSeedVersion: 0,
  };
}

export function App({
  initialScreen,
  initialZoneSlug,
}: {
  initialScreen?: WorkspaceScreen;
  initialZoneSlug?: string;
}) {
  const { user, signOut } = useAuth();
  const currentUserEmail = user?.email ?? null;
  const [state, setState] = useState<PersistedState>(() => withStudyStarters(loadInitialState()));
  const [routeZoneSlug, setRouteZoneSlug] = useState<string | null>(initialZoneSlug ?? null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileZonesOpen, setMobileZonesOpen] = useState(false);
  const [modal, setModal] = useState<
    null | 'create-zone' | 'manage-zones' | 'create-party' | 'meeting-details' | 'create-crew'
  >(null);
  const [imagePicker, setImagePicker] = useState<ImagePickerRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Runtime music playback state (always starts paused to respect browser autoplay policies)
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [musicTimeSec, setMusicTimeSec] = useState(0);
  const [musicMuted, setMusicMuted] = useState(false);

  // Deep links such as /admin/users open that screen on mount.
  useEffect(() => {
    if (!initialScreen) return;
    setState((prev) =>
      prev.activeScreen === initialScreen ? prev : { ...prev, activeScreen: initialScreen }
    );
  }, [initialScreen]);

  // A zone URL opens that zone's own page on mount and on refresh.
  useEffect(() => {
    if (!initialZoneSlug) return;
    setState((prev) => {
      const zone = findZoneBySlug(prev.zones, initialZoneSlug);
      return {
        ...prev,
        activeScreen: 'dashboard',
        activeZoneId: zone ? zone.id : prev.activeZoneId,
      };
    });
  }, [initialZoneSlug]);

  // Back and forward buttons follow the address bar.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const applyPath = () => {
      const path = window.location.pathname;
      const zoneMatch = path.match(/^\/app\/zones\/([^/]+)\/?$/);
      if (zoneMatch) {
        const slug = zoneMatch[1];
        setRouteZoneSlug(slug);
        setState((prev) => {
          const zone = findZoneBySlug(prev.zones, slug);
          return {
            ...prev,
            activeScreen: 'dashboard',
            activeZoneId: zone ? zone.id : prev.activeZoneId,
          };
        });
        return;
      }
      if (path === '/admin' || path.startsWith('/admin/')) {
        const screen = ADMIN_PATH_SCREENS[path] ?? 'admin-overview';
        setRouteZoneSlug(null);
        setState((prev) => ({ ...prev, activeScreen: screen }));
        return;
      }
      if (path === '/app' || path === '/') {
        setRouteZoneSlug(null);
        setState((prev) => ({ ...prev, activeScreen: 'dashboard' }));
      }
    };
    window.addEventListener('popstate', applyPath);
    return () => window.removeEventListener('popstate', applyPath);
  }, []);

  useEffect(() => {
    try {
      const serializableState: PersistedState = {
        ...state,
        musicTracks: sanitizePersistedTracks(state.musicTracks),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializableState));
    } catch {
      // A full or blocked storage would silently drop new messages and images,
      // so say it once instead of failing without a sign.
      if (!storageWarningShown) {
        storageWarningShown = true;
        console.warn(
          'WryxHub could not save workspace state. Storage is full or blocked, so recent changes may not survive a refresh.'
        );
      }
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  const navigate = (screen: WorkspaceScreen) => {
    // Admin screens belong to /admin and to admin accounts only.
    if (screen.startsWith('admin-') && user?.role !== 'admin') {
      showToast('The admin console needs an admin account.');
      return;
    }
    setSearchQuery('');
    setMobileNavOpen(false);
    setMobileZonesOpen(false);
    setRouteZoneSlug(null);
    setState((prev) => ({ ...prev, activeScreen: screen }));
    // Keep the address bar in step with the screen so refresh and back/forward
    // links point at the same place.
    if (!screen.startsWith('sign-')) {
      syncUrl(screen.startsWith('admin-') ? '/admin' : '/app', 'replace');
    }
  };

  const selectZone = (zoneId: string) => {
    setSearchQuery('');
    setMobileNavOpen(false);
    setMobileZonesOpen(false);
    const zone = state.zones.find((candidate) => candidate.id === zoneId);
    if (!zone) {
      showToast('Zone not found.');
      return;
    }
    if (!canAccessZone(zone, currentUserEmail)) {
      showToast(`${zone.name} is a private zone.`);
      return;
    }
    if (zone.archivedAt) {
      showToast(`${zone.name} is archived. Restore it in Manage.`);
      return;
    }
    setRouteZoneSlug(zone.slug);
    setState((prev) => ({
      ...prev,
      activeZoneId: zone.id,
      activeScreen: 'dashboard',
    }));
    syncUrl(zonePath(zone.slug));
  };

  const routeZone = routeZoneSlug ? findZoneBySlug(state.zones, routeZoneSlug) : null;
  const routeZoneAllowed =
    routeZone !== null && !routeZone.archivedAt && canAccessZone(routeZone, currentUserEmail);
  const routeZoneBlocked = routeZoneSlug !== null && !routeZoneAllowed;
  // The zone screen owns the viewport on desktop: the sidebars stay put and
  // only the chat feed scrolls. Other screens keep normal page scrolling.
  const dashboardLayoutLocked = state.activeScreen === 'dashboard' && !routeZoneBlocked;
  const zoneUnavailableReason: 'missing' | 'private' | 'archived' | null = !routeZoneBlocked
    ? null
    : !routeZone
    ? 'missing'
    : routeZone.archivedAt
    ? 'archived'
    : 'private';
  const activeZone =
    (routeZoneAllowed ? routeZone : null) ||
    state.zones.find((candidate) => candidate.id === state.activeZoneId) ||
    state.zones[0];
  const currentZoneId = activeZone.id;
  const sidebarZones = visibleZones(state.zones, currentUserEmail);
  const sidebarActiveZoneId = routeZoneSlug ? routeZone?.id ?? '' : state.activeZoneId;
  const activeReplay =
    state.replays.find((r) => r.id === state.activeReplayId) || state.replays[0];
  const activeTrack =
    state.musicTracks.find((t) => t.id === state.activeTrackId) || state.musicTracks[0];
  const unreadInboxCount = countUnreadInbox(state.inbox);
  const userAvatar = resolveCustomImage(state.settings.avatarUrl, IMAGES.avatarTrishit);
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
    const duration = activeTrack.durationSec;
    const timer = window.setInterval(() => {
      if (wryxMusicEngine.getIsUsingHtmlAudio()) return;
      // Clamp at the end; the effect below advances once. A timer inside a
      // state updater would fire twice in StrictMode and skip a track.
      setMusicTimeSec((prev) => Math.min(duration, prev + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isMusicPlaying, activeTrack]);

  useEffect(() => {
    if (!isMusicPlaying || !activeTrack) return;
    if (musicTimeSec < activeTrack.durationSec) return;
    handleAdvanceTrack(true);
  }, [musicTimeSec, isMusicPlaying, activeTrack, handleAdvanceTrack]);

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

  const handleToggleTrackLike = (trackId: string) => {
    const target = state.musicTracks.find((t) => t.id === trackId);
    setState((prev) => ({
      ...prev,
      musicTracks: prev.musicTracks.map((t) =>
        t.id === trackId ? { ...t, liked: !t.liked } : t
      ),
    }));
    if (target) {
      showToast(
        target.liked
          ? `Removed "${target.title}" from Favorites`
          : `Saved "${target.title}" to Favorites`
      );
    }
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

  const handleAddMusicTrack = (payload: {
    title: string;
    artist: string;
    vibe: MusicVibe;
    audioUrl?: string;
    durationSec?: number;
  }) => {
    const created = createCustomTrack({
      id: `trk-${Date.now()}`,
      title: payload.title,
      artist: payload.artist,
      vibe: payload.vibe,
      coverImage: VIBE_DEFAULT_COVERS[payload.vibe],
      addedBy: state.settings.displayName,
      audioUrl: payload.audioUrl,
      durationSec: payload.durationSec,
    });
    setState((prev) => ({
      ...prev,
      musicTracks: [created, ...prev.musicTracks],
      activeTrackId: created.id,
    }));
    setMusicTimeSec(0);
    setIsMusicPlaying(true);
    wryxMusicEngine.playTrack(created, 0);
    showToast(`Now playing "${created.title}"!`);
  };

  const handleSendMessage = (
    channelId: string,
    text: string,
    attachmentImage?: string,
    replyTo?: ChatMessage['replyTo']
  ) => {
    const now = new Date();
    const timestamp = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    localMessageSeq += 1;
    const newMessage: ChatMessage = {
      id: `m-${Date.now()}-${localMessageSeq}`,
      zoneId: currentZoneId,
      channelId,
      authorName: state.settings.displayName,
      authorAvatar: userAvatar,
      authorRingClass: 'ring-dark-primary/50',
      timestamp,
      text,
      attachmentImage,
      reactions: [],
      replyTo,
    };
    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, newMessage],
      zones: prev.zones.map((z) =>
        z.id === currentZoneId ? { ...z, messageCount: z.messageCount + 1 } : z
      ),
    }));
  };

  const handleToggleReaction = (messageId: string, reactionId: string) => {
    setState((prev) => ({
      ...prev,
      messages: toggleMessageReaction(prev.messages, messageId, reactionId),
    }));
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
        createdBy: currentUserEmail ?? DEMO_OWNER_EMAIL,
        createdByName: user?.name,
        members: [],
      },
      state.zones,
      String(Date.now()).slice(-3)
    );
    const welcomeMsg = zoneActivityMessage(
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
    setRouteZoneSlug(newZone.slug);
    syncUrl(zonePath(newZone.slug));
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

    if (archived && routeZoneSlug === zone.slug) {
      setRouteZoneSlug('general');
      setState((prev) => ({ ...prev, activeZoneId: 'general', activeScreen: 'dashboard' }));
      syncUrl(zonePath('general'), 'replace');
    }
    showToast(
      archived ? `Archived "${zone.name}".` : `Restored "${zone.name}".`
    );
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
      const next = removeZoneSafely(prev.zones, prev.activeZoneId, zoneId);
      return {
        ...prev,
        zones: next.zones,
        messages: removeZoneMessages(prev.messages, zoneId),
        activeZoneId: next.activeZoneId,
      };
    });

    if (routeZoneSlug === zone.slug) {
      // Land on a zone this user can still open: never an archived or private
      // zone that would only show the unavailable screen.
      const remaining = state.zones.filter((candidate) => candidate.id !== zoneId);
      const fallback = visibleZones(remaining, currentUserEmail)[0] ?? remaining[0];
      const fallbackSlug = fallback?.slug ?? 'general';
      setRouteZoneSlug(fallbackSlug);
      if (fallback) {
        setState((prev) => ({ ...prev, activeZoneId: fallback.id }));
      }
      syncUrl(zonePath(fallbackSlug), 'replace');
    }
    showToast(`Removed "${zone.name}" and its messages.`);
  };

  const handleStartCall = (roomTitle?: string) => {
    setState((prev) => ({
      ...prev,
      activeCallRoom: roomTitle || `${activeZone.name} · Arena Sync`,
      activeScreen: 'video-call',
    }));
  };

  // --- Changeable Image Handlers ---
  const openAvatarPicker = () => {
    setImagePicker({
      title: 'Change Profile Avatar',
      currentSrc: userAvatar,
      defaultSrc: IMAGES.avatarTrishit,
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
    const defaultCrew = INITIAL_CREWS.find((c) => c.id === crewId);
    setImagePicker({
      title: `Change ${crew.name} Cover`,
      currentSrc: crew.image,
      defaultSrc: defaultCrew?.image,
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
    const defaultClip = INITIAL_REPLAYS.find((r) => r.id === replayId);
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

  const openScreenShareImagePicker = () => {
    setImagePicker({
      title: 'Change Shared Screen Feed',
      currentSrc: resolveCustomImage(
        state.customImages.screenShare,
        IMAGES.screenSharePreview
      ),
      defaultSrc: IMAGES.screenSharePreview,
      category: 'banner',
      aspect: 'wide',
      onApply: (nextSrc) => {
        setState((prev) => ({
          ...prev,
          customImages: { ...prev.customImages, screenShare: nextSrc },
        }));
        showToast('Updated shared screen preview!');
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

  // Full-screen Auth Pages
  if (state.activeScreen === 'sign-in' || state.activeScreen === 'sign-up') {
    return (
      <MotionConfig reducedMotion="user">
        <AuthView
          mode={state.activeScreen}
          zones={state.zones}
          activeZoneId={state.activeZoneId}
          onSelectZone={(zoneId) => {
            selectZone(zoneId);
            showToast('Entered selected zone!');
          }}
          authHeroImage={state.customImages.authHero}
          partyImage={state.customImages.partyCard}
          onSwitchMode={navigate}
          onCompleteAuth={(displayName, handle) => {
            setState((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                displayName: displayName || prev.settings.displayName,
                handle: handle || prev.settings.handle,
              },
              activeScreen: 'dashboard',
            }));
            showToast('Welcome to WryxHub!');
          }}
          onShowToast={showToast}
        />
        <AnimatePresence>
          {imagePicker && (
            <ImagePickerModal
              request={imagePicker}
              onClose={() => setImagePicker(null)}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}
        </AnimatePresence>
      </MotionConfig>
    );
  }

  const openModCount =
    state.safetyQueue.length + state.modReports.filter((r) => !r.resolved).length + 3;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`w-full min-h-dvh flex flex-col gap-gutter-md p-gutter-md items-stretch ${
          dashboardLayoutLocked
            ? 'lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:grid lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[276px_1fr_320px]'
            : 'lg:grid lg:grid-cols-[276px_1fr_320px]'
        }`}
      >
        {/* Mobile Header Bar for Small Viewports — Click WryxHub logo/text to toggle Zones */}
        <div className="lg:hidden flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-lg py-gutter-sm">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setMobileZonesOpen((prev) => !prev)}
              aria-expanded={mobileZonesOpen}
              aria-controls="mobile-wryxhub-zones-panel"
              aria-label="WryxHub — Toggle zone options"
              className="inline-flex items-center gap-gutter-sm text-dark-on-surface rounded-xl pr-2 py-1 hover:bg-dark-surface-container/70 transition-colors"
            >
              <span className="w-8 h-8 rounded-md bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center clay-btn-primary shrink-0">
                <Icon name={isAdminScreen ? 'admin_panel_settings' : 'hub'} size={18} filled />
              </span>
              <span className="font-headline text-headline-md">WryxHub</span>
              <motion.span
                animate={{ rotate: mobileZonesOpen ? 180 : 0 }}
                transition={{ duration: 0.2 }}
                className="inline-flex text-dark-on-surface-variant"
              >
                <Icon name="keyboard_arrow_down" size={18} />
              </motion.span>
            </motion.button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle workspace navigation"
              className="px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container clay-pill text-dark-secondary font-label text-label-md flex items-center gap-gutter-xs"
            >
              <Icon name={mobileNavOpen ? 'close' : 'menu'} size={18} />
              <span>{mobileNavOpen ? 'Close' : 'Menu'}</span>
            </button>
          </div>

          <AnimatePresence initial={false}>
            {mobileZonesOpen && (
              <motion.section
                id="mobile-wryxhub-zones-panel"
                aria-label="Your Zones"
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                className="overflow-hidden rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                    Your Zones
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileZonesOpen(false);
                      setModal('manage-zones');
                    }}
                    className="px-gutter-sm py-0.5 rounded-md bg-dark-surface-container-high clay-pill text-dark-secondary font-label text-label-sm"
                  >
                    Manage
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  {sidebarZones.map((zone) => {
                    const isActive = zone.id === sidebarActiveZoneId;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => selectZone(zone.id)}
                        className={`p-gutter-sm rounded-lg flex items-center gap-gutter-sm text-left transition-colors ${
                          isActive
                            ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                            : 'bg-dark-surface-container clay-pill text-dark-on-surface'
                        }`}
                      >
                        <Icon
                          name={zone.icon}
                          size={16}
                          className={`shrink-0 ${isActive ? '' : zone.iconColorClass}`}
                        />
                        <span className="font-label text-label-md truncate">{zone.name}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileZonesOpen(false);
                      setModal('create-zone');
                    }}
                    className="p-gutter-sm rounded-lg bg-dark-surface-container-lowest clay-inset border border-dashed border-dark-primary/45 text-dark-primary flex items-center gap-gutter-xs text-left"
                  >
                    <Icon name="add_circle" size={16} className="shrink-0" />
                    <span className="font-label text-label-sm whitespace-nowrap">Create Zone</span>
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* 1. LEFT SIDEBAR (Responsive Drawer on Mobile, Persistent on Desktop) */}
        <div className={`${mobileNavOpen ? 'block' : 'hidden'} lg:block lg:min-h-0`}>
          {isAdminScreen ? (
            <AdminLeftSidebar
              activeScreen={state.activeScreen}
              openModCount={openModCount}
              membersCountLabel="14.8K"
              userSettings={state.settings}
              zones={sidebarZones}
              activeZoneId={sidebarActiveZoneId}
              onSelectZone={selectZone}
              onOpenCreateZone={() => setModal('create-zone')}
              onOpenManageZones={() => setModal('manage-zones')}
              onSelectScreen={navigate}
            />
          ) : (
            <LeftSidebar
              zones={sidebarZones}
              activeZoneId={sidebarActiveZoneId}
              activeScreen={state.activeScreen}
              unreadInboxCount={unreadInboxCount}
              userSettings={state.settings}
              activeTrack={activeTrack}
              isMusicPlaying={isMusicPlaying}
              onToggleMusicPlay={handleToggleMusicPlay}
              onNextMusicTrack={() => handleAdvanceTrack(false)}
              onSelectZone={selectZone}
              onSelectScreen={navigate}
              onOpenCreateZone={() => setModal('create-zone')}
              onOpenManageZones={() => setModal('manage-zones')}
              onChangeStatus={(status) => {
                setState((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, status },
                }));
                showToast(`Status updated to ${status}`);
              }}
              onSignOut={() => {
                void signOut();
              }}
            />
          )}
        </div>

        {/* 2 & 3. CENTER WORKSPACE + RIGHT SIDEBAR PER SCREEN */}
        {state.activeScreen === 'dashboard' && routeZoneBlocked && (
          <ZoneUnavailable
            reason={zoneUnavailableReason}
            slug={routeZoneSlug ?? ''}
            onOpenGeneral={() => selectZone('general')}
            onCreateZone={() => setModal('create-zone')}
          />
        )}

        {state.activeScreen === 'dashboard' && !routeZoneBlocked && (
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
            onSendMessage={(ch, text, attachmentImage, replyTo) =>
              handleSendMessage(ch, text, attachmentImage, replyTo)
            }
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
            items={state.inbox}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onMarkRead={(id) =>
              setState((prev) => ({
                ...prev,
                inbox: prev.inbox.map((i) => (i.id === id ? { ...i, unread: false } : i)),
              }))
            }
            onReply={(id, text) => {
              setState((prev) => ({
                ...prev,
                inbox: prev.inbox.map((i) =>
                  i.id === id
                    ? {
                        ...i,
                        unread: false,
                        replies: [
                          ...i.replies,
                          {
                            id: `rep-${Date.now()}`,
                            author: prev.settings.displayName,
                            text,
                            timestamp: 'Just now',
                          },
                        ],
                      }
                    : i
                ),
              }));
              showToast('Reply sent!');
            }}
            onStartMeeting={() => handleStartCall('Crystal Citadel Raid')}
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
              setState((prev) => ({
                ...prev,
                crews: prev.crews.map((c) =>
                  c.id === crewId ? { ...c, joined: !c.joined } : c
                ),
              }));
              if (target) {
                showToast(target.joined ? `Left ${target.name}` : `Joined ${target.name}!`);
              }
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
            onStartMeeting={() => handleStartCall('Discover Squad Lobby')}
            onNavigate={navigate}
          />
        )}

        {state.activeScreen === 'crew' && (
          <CrewView
            userAvatar={userAvatar}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onStartMeeting={() => handleStartCall('Apex Cyber Squad · Voice Lobby')}
            onNavigate={navigate}
            onSelectZone={selectZone}
            onShowToast={showToast}
          />
        )}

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
            onChangeTrackCover={openTrackCoverPicker}
            onShareTrackToZone={handleShareTrackToZone}
            onStartMeeting={() => handleStartCall('Music Lounge · Listening Party')}
            onNavigate={navigate}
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

        {state.activeScreen === 'video-call' && (
          <VideoCallView
            roomTitle={state.activeCallRoom}
            screenShareImage={state.customImages.screenShare}
            userSettings={state.settings}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notificationCount={state.notificationCount}
            onClearNotifications={() => {
              setState((prev) => ({ ...prev, notificationCount: 0 }));
              showToast('Notifications cleared.');
            }}
            onChangeScreenShare={openScreenShareImagePicker}
            onEndCall={() => {
              navigate('dashboard');
              showToast('Left voice & screen share call.');
            }}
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
            userEmail={currentUserEmail}
            onSignOut={() => {
              void signOut();
              showToast('Signed out.');
            }}
          />
        )}

        {state.activeScreen === 'dev-zone' && (
          <div className="lg:col-span-2 min-w-0 flex flex-col">
            <DevZoneView />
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
              onStartCall={(roomTitle) => handleStartCall(roomTitle)}
            />
          )}

          {modal === 'meeting-details' && (
            <InfoActionModal
              title="WryxHub Product & Design Sync"
              body="Scheduled Today at 4:30 PM in General Room with 12 squad members attending. Agenda: Sprint kickoff, claymorphic UI polish, and live 60fps WebRTC relay check."
              primaryLabel="Join Live Room"
              onPrimary={() => handleStartCall('General Room · Product & Design Sync')}
              onClose={() => setModal(null)}
            />
          )}

          {modal === 'create-crew' && (
            <InfoActionModal
              title="Launch a New Squad Crew"
              body="Create a public or invite-only crew hub with dedicated ranked channels, 60fps replay vault, and tournament brackets."
              primaryLabel="Open Crew Lobby"
              onPrimary={() => navigate('crew')}
              onClose={() => setModal(null)}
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

        {/* TOAST BANNER */}
        <AnimatePresence>
          {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

function ZoneUnavailable({
  reason,
  slug,
  onOpenGeneral,
  onCreateZone,
}: {
  reason: 'missing' | 'private' | 'archived' | null;
  slug: string;
  onOpenGeneral: () => void;
  onCreateZone: () => void;
}) {
  const isPrivate = reason === 'private';
  const isArchived = reason === 'archived';
  return (
    <div className="lg:col-span-2 flex items-center justify-center min-w-0">
      <section className="w-full max-w-lg rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
        <span className="w-14 h-14 rounded-2xl bg-dark-surface-container-high clay-pill flex items-center justify-center text-dark-secondary">
          <Icon name={isPrivate ? 'lock' : isArchived ? 'archive' : 'search_off'} size={26} />
        </span>
        <h1 className="font-headline text-headline-lg text-dark-on-surface">
          {isPrivate ? 'This zone is private' : isArchived ? 'This zone is archived' : 'Zone not found'}
        </h1>
        <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
          {isPrivate
            ? `Only invited members can open /app/zones/${slug}. Ask a zone admin for access.`
            : isArchived
            ? 'Restore this zone from Manage Your Zones to open it again.'
            : `There is no zone at /app/zones/${slug}. It may have been renamed or deleted.`}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
          <button
            type="button"
            onClick={onOpenGeneral}
            className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
          >
            Open General Zone
          </button>
          <button
            type="button"
            onClick={onCreateZone}
            className="px-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container clay-pill font-label text-label-md text-dark-on-surface-variant"
          >
            Create Zone
          </button>
        </div>
      </section>
    </div>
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
