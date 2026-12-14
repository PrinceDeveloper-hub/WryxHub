import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { IMAGES } from '../data/mockData';
import type {
  CallParticipant,
  JitsiRoomConfig,
  UserSettings,
  WatchPartyState,
  WorkspaceScreen,
} from '../types';
import type { CallIdentity } from '../lib/backend';
import {
  setJitsiAudioMuted,
  setJitsiVideoMuted,
  toggleJitsiHand,
  toggleJitsiScreenShare,
  type JitsiMeetingApi,
} from '../lib/calling/jitsi';
import { formatCallTimer } from '../utils/workspaceLogic';
import { resolveCustomImage } from '../utils/imageLogic';
import { Icon } from '../components/Icon';
import { JitsiStage } from '../components/calling/JitsiStage';
import { LocalMediaStage } from '../components/calling/LocalMediaStage';
import { WatchPartyPanel } from '../components/calling/WatchPartyPanel';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface CallMessage {
  id: string;
  authorName: string;
  avatar?: string;
  initials?: string;
  timestamp: string;
  text: string;
}

interface VideoCallViewProps {
  roomTitle: string;
  callKind: 'voice' | 'video';
  participants: CallParticipant[];
  userSettings: UserSettings;
  callClientKey: string;
  caller: CallIdentity;
  jitsiConfig?: JitsiRoomConfig | null;
  watchPartyEnabled: boolean;
  watchParty?: WatchPartyState | null;
  canControlWatchParty: boolean;
  canEndForAll: boolean;
  /** Chat lines streamed from Convex for the active call room. */
  remoteMessages?: CallMessage[];
  /** Persist an in-call chat message. */
  onSendChat?: (text: string) => void;
  /** Persist local mic/camera/screen-share changes for the call roster. */
  onMediaChange?: (patch: {
    isMuted?: boolean;
    isCameraOn?: boolean;
    isScreenSharing?: boolean;
  }) => void;
  onHeartbeat?: () => void;
  onCallJoined?: () => void;
  onRefreshJitsiConfig?: () => Promise<JitsiRoomConfig | null>;
  onCopyInviteLink: () => void;
  onStartWatchParty: (sourceUrl: string, sourceTitle: string) => Promise<boolean>;
  onControlWatchParty: (patch: {
    isPlaying?: boolean;
    positionSeconds?: number;
    playbackRate?: number;
  }) => Promise<boolean>;
  onEndWatchParty: () => Promise<boolean>;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onEndCall: () => void;
  onEndCallForAll: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

const DEFAULT_CALL_PARTICIPANTS: CallParticipant[] = [
  { id: 'p-riya', name: 'Riya Sharma', avatar: IMAGES.avatarRiya },
  { id: 'p-aarav', name: 'Aarav', avatar: IMAGES.avatarAarav },
  { id: 'p-meera', name: 'Meera Nair', initials: 'MN' },
];

const initialsFor = (name: string, provided?: string) =>
  provided ??
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const VideoCallView: React.FC<VideoCallViewProps> = ({
  roomTitle,
  callKind,
  participants,
  userSettings,
  callClientKey,
  caller,
  jitsiConfig,
  watchPartyEnabled,
  watchParty,
  canControlWatchParty,
  canEndForAll,
  remoteMessages,
  onSendChat,
  onMediaChange,
  onHeartbeat,
  onCallJoined,
  onRefreshJitsiConfig,
  onCopyInviteLink,
  onStartWatchParty,
  onControlWatchParty,
  onEndWatchParty,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onEndCall,
  onEndCallForAll,
  onNavigate,
  onShowToast,
}) => {
  const userAvatar = resolveCustomImage(userSettings.avatarUrl, IMAGES.avatarTrishit);
  const roster = participants.length > 0 ? participants : DEFAULT_CALL_PARTICIPANTS;
  const isVideoCall = callKind === 'video';
  const [elapsedSec, setElapsedSec] = useState(0);
  const [layoutMode, setLayoutMode] = useState<'screen' | 'grid'>(isVideoCall ? 'screen' : 'grid');
  const [micOn, setMicOn] = useState(!jitsiConfig?.startWithAudioMuted);
  const [camOn, setCamOn] = useState(isVideoCall && !jitsiConfig?.startWithVideoMuted);
  const [sharing, setSharing] = useState(false);
  const [mediaStatus, setMediaStatus] = useState<'connecting' | 'live' | 'error'>(
    jitsiConfig?.configured ? 'connecting' : 'error',
  );
  const [jitsiError, setJitsiError] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'chat' | 'people' | 'watch'>('chat');
  const [callMessages, setCallMessages] = useState<CallMessage[]>([]);
  const [draft, setDraft] = useState('');

  const jitsiApiRef = useRef<JitsiMeetingApi | null>(null);
  const heartbeatRef = useRef(onHeartbeat);
  const refreshRef = useRef(onRefreshJitsiConfig);
  const joinedRef = useRef(onCallJoined);
  heartbeatRef.current = onHeartbeat;
  refreshRef.current = onRefreshJitsiConfig;
  joinedRef.current = onCallJoined;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!jitsiConfig?.roomName) return;
    setMicOn(!jitsiConfig.startWithAudioMuted);
    setCamOn(!jitsiConfig.startWithVideoMuted && callKind === 'video');
    setSharing(false);
    setMediaStatus(jitsiConfig.configured ? 'connecting' : 'error');
    setJitsiError(
      jitsiConfig.configured
        ? null
        : jitsiConfig.reason === 'jitsi-secret-missing'
          ? 'JITSI_JWT_SECRET is missing from the Convex deployment.'
          : 'Set JITSI_DOMAIN and JITSI_JWT_SECRET in Convex to enable call media.',
    );
  }, [
    callKind,
    jitsiConfig?.configured,
    jitsiConfig?.reason,
    jitsiConfig?.roomName,
    jitsiConfig?.startWithAudioMuted,
    jitsiConfig?.startWithVideoMuted,
  ]);

  // Convex presence heartbeat plus short-lived JWT refresh. Refreshing the
  // token does not remount Jitsi, so an active call keeps its media session.
  useEffect(() => {
    const timer = window.setInterval(() => {
      heartbeatRef.current?.();
      const expiresAt = jitsiConfig?.expiresAt;
      if (expiresAt && Date.now() / 1000 >= expiresAt - 600) {
        void refreshRef.current?.();
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [jitsiConfig?.expiresAt]);

  const remoteSignature = remoteMessages?.length
    ? `${remoteMessages.length}:${remoteMessages[remoteMessages.length - 1].id}`
    : '';

  useEffect(() => {
    if (!remoteMessages?.length) return;
    setCallMessages(remoteMessages);
  }, [remoteSignature]);

  const handleSendCallMessage = (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setCallMessages((prev) => [
      ...prev,
      {
        id: `cm-local-${Date.now()}`,
        authorName: userSettings.displayName,
        avatar: userAvatar,
        timestamp: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        text,
      },
    ]);
    onSendChat?.(text);
    setDraft('');
  };

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    if (jitsiApiRef.current) setJitsiAudioMuted(jitsiApiRef.current, !next);
    onMediaChange?.({ isMuted: !next });
  };

  const toggleCamera = () => {
    const next = !camOn;
    setCamOn(next);
    if (jitsiApiRef.current) setJitsiVideoMuted(jitsiApiRef.current, !next);
    onMediaChange?.({ isCameraOn: next });
  };

  const toggleScreenShare = () => {
    const next = !sharing;
    setLayoutMode(next ? 'screen' : layoutMode);
    if (jitsiApiRef.current) toggleJitsiScreenShare(jitsiApiRef.current);
    setSharing(next);
    onMediaChange?.({ isScreenSharing: next });
  };

  const visibleMessages = callMessages.filter(
    (message) =>
      !searchQuery.trim() ||
      message.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      message.authorName.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const activeCount = roster.filter((person) => person.status !== 'left').length + 1;
  const mediaLabel =
    mediaStatus === 'live'
      ? 'Connected'
      : mediaStatus === 'connecting'
        ? 'Connecting'
        : 'Media unavailable';

  return (
    <>
      {/* 2. CENTER MAIN WORKSPACE — ACTIVE JITSI CALL */}
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search anything..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => setRightTab('people')}
          onStartMeeting={() => onNavigate('dashboard')}
          inCall
          callTimer={formatCallTimer(elapsedSec)}
          onEndCall={onEndCall}
        />

        {/* Call Status & Layout Bar */}
        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container inline-flex items-center gap-1 shrink-0">
              <Icon name="sensors" size={14} filled />
              <span className="font-label text-label-sm">LIVE</span>
            </span>
            <div className="flex items-center gap-gutter-sm min-w-0">
              <h1 className="font-title text-title-md text-dark-on-surface truncate">
                {roomTitle}
              </h1>
              {jitsiConfig?.configured && (
                <span className="font-mono text-mono-sm text-dark-secondary shrink-0 truncate">
                  {jitsiConfig.domain}
                </span>
              )}
              <span
                className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                  mediaStatus === 'live'
                    ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                    : mediaStatus === 'connecting'
                      ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                      : 'bg-dark-error-container text-dark-on-error-container'
                }`}
              >
                {mediaLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={toggleScreenShare}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                sharing
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container text-dark-on-surface-variant clay-pill hover:bg-dark-surface-container-high hover:text-dark-on-surface'
              }`}
            >
              <Icon name="present_to_all" size={15} />
              <span className="font-label text-label-md">
                {sharing ? 'Stop Sharing' : 'Screen Share'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'grid'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container text-dark-on-surface-variant clay-pill hover:bg-dark-surface-container-high hover:text-dark-on-surface'
              }`}
            >
              <Icon name="grid_view" size={15} />
              <span className="font-label text-label-md">Grid</span>
            </button>
          </div>
        </div>

        {/* Main Call & Screen Share Stage */}
        <section
          aria-label="Active Jitsi call and participant roster"
          className="flex-1 flex flex-col justify-between rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg gap-gutter-md"
        >
          <div className="relative rounded-2xl bg-dark-surface-container-lowest clay-card overflow-hidden">
            {jitsiConfig?.configured ? (
              <div className={jitsiConfig.kind === 'video' && layoutMode === 'screen' ? 'h-[360px]' : 'h-[300px]'}>
                <JitsiStage
                  config={jitsiConfig}
                  caller={caller}
                  apiRef={jitsiApiRef}
                  onJoined={() => {
                    setMediaStatus('live');
                    joinedRef.current?.();
                  }}
                  onLeft={() => setMediaStatus('error')}
                  onAudioChanged={(muted) => {
                    setMicOn(!muted);
                    onMediaChange?.({ isMuted: muted });
                  }}
                  onCameraChanged={(enabled) => {
                    setCamOn(enabled);
                    onMediaChange?.({ isCameraOn: enabled });
                  }}
                  onScreenShareChanged={(active) => {
                    setSharing(active);
                    if (active) setLayoutMode('screen');
                    onMediaChange?.({ isScreenSharing: active });
                  }}
                  onConnectionChanged={(connected) =>
                    setMediaStatus(connected ? 'live' : 'connecting')
                  }
                  onError={(message) => {
                    setJitsiError(message);
                    setMediaStatus('error');
                    onShowToast(message);
                  }}
                />
              </div>
            ) : (
              // Jitsi is not configured yet: use the browser's own camera and
              // microphone instead of blocking the room with an error panel.
              <div className="h-[300px] flex flex-col gap-gutter-sm">
                <LocalMediaStage
                  wantCamera={camOn}
                  wantMic={micOn}
                  name={userSettings.displayName}
                  avatar={userAvatar}
                  initials={initialsFor(userSettings.displayName)}
                  className="flex-1 min-h-0"
                />
                <span className="font-body text-body-sm text-dark-on-surface-variant px-gutter-sm">
                  Local preview only. Set JITSI_DOMAIN and JITSI_JWT_SECRET on the Convex
                  deployment to connect the room's audio and video.
                </span>
              </div>
            )}

            <div className="absolute top-3 left-3 inline-flex items-center gap-gutter-sm px-gutter-md py-1.5 rounded-full bg-dark-surface-container-lowest/90 border border-dark-secondary/40 clay-pill pointer-events-none">
              <Icon name={isVideoCall ? 'videocam' : 'headphones'} size={15} className="text-dark-secondary" />
              <span className="font-label text-label-md text-dark-on-surface">
                {isVideoCall ? 'Video call' : 'Voice channel'} · {callClientKey.slice(0, 14)}
              </span>
            </div>
          </div>

          {/* Participant roster row; Jitsi renders real video in the stage above. */}
          <div
            className={`grid gap-gutter-md ${
              layoutMode === 'grid' ? 'grid-cols-1 sm:grid-cols-2 flex-1' : 'grid-cols-2 xl:grid-cols-4'
            }`}
          >
            <article
              className={`relative rounded-xl bg-dark-surface-container clay-card p-gutter-md flex flex-col items-center justify-center gap-gutter-sm ${
                micOn ? 'ring-2 ring-online/70' : ''
              }`}
            >
              <span className="absolute top-2 right-2 px-gutter-sm py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container">
                <span className="font-label text-label-sm">Host</span>
              </span>
              <div className="relative mt-gutter-xs">
                {camOn ? (
                  <SafeImage
                    src={userAvatar}
                    alt={userSettings.displayName}
                    fallbackText="TK"
                    className={`rounded-full object-cover ring-2 ring-online ${
                      layoutMode === 'grid' ? 'w-20 h-20' : 'w-14 h-14'
                    }`}
                  />
                ) : (
                  <div
                    className={`rounded-full bg-dark-surface-container-highest text-dark-on-surface flex items-center justify-center ${
                      layoutMode === 'grid' ? 'w-20 h-20' : 'w-14 h-14'
                    }`}
                  >
                    <Icon name="videocam_off" size={24} className="text-dark-on-surface-variant" />
                  </div>
                )}
              </div>
              <div className="w-full flex items-center justify-between gap-gutter-xs pt-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface truncate">
                  {userSettings.displayName} (You)
                </span>
                <Icon
                  name={micOn ? 'mic' : 'mic_off'}
                  size={16}
                  className={micOn ? 'text-online' : 'text-dark-error'}
                />
              </div>
            </article>

            {roster.map((participant) => {
              const initials = initialsFor(participant.name, participant.initials);
              return (
                <article
                  key={participant.id}
                  className={`relative rounded-xl bg-dark-surface-container clay-card p-gutter-md flex flex-col items-center justify-center gap-gutter-sm ${
                    participant.status === 'joined' ? 'ring-2 ring-online/50' : ''
                  }`}
                >
                  {participant.status && participant.status !== 'joined' && (
                    <span className="absolute top-2 right-2 px-gutter-sm py-0.5 rounded-full bg-dark-surface-container-highest">
                      <span className="font-label text-label-sm text-dark-on-surface-variant capitalize">
                        {participant.status}
                      </span>
                    </span>
                  )}
                  <div className="relative">
                    {participant.avatar ? (
                      <SafeImage
                        src={participant.avatar}
                        alt={participant.name}
                        fallbackText={initials}
                        className={`rounded-full object-cover ring-2 ring-dark-secondary/60 ${
                          layoutMode === 'grid' ? 'w-20 h-20' : 'w-16 h-16'
                        }`}
                      />
                    ) : (
                      <div
                        className={`rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center clay-pill ${
                          layoutMode === 'grid' ? 'w-20 h-20' : 'w-16 h-16'
                        }`}
                      >
                        <span className="font-headline text-headline-md">{initials}</span>
                      </div>
                    )}
                  </div>
                  <div className="w-full flex items-center justify-between gap-gutter-xs pt-gutter-xs">
                    <span className="font-label text-label-md text-dark-on-surface truncate">
                      {participant.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {participant.isScreenSharing && (
                        <Icon name="screen_share" size={15} className="text-dark-secondary" />
                      )}
                      <Icon
                        name={participant.isMuted ? 'mic_off' : 'mic'}
                        size={16}
                        className={participant.isMuted ? 'text-dark-error' : 'text-online'}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* 3D Tactile Call Control Dock */}
          <div className="pt-gutter-sm border-t border-dark-outline-variant/50 flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="inline-flex flex-wrap items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-2xl bg-dark-surface-container-lowest clay-inset"
            >
              <button
                type="button"
                onClick={toggleMic}
                aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  micOn
                    ? 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                    : 'bg-dark-error-container text-dark-on-error-container clay-btn-danger'
                }`}
              >
                <Icon name={micOn ? 'mic' : 'mic_off'} size={18} className={micOn ? 'text-online' : ''} />
                <span className="font-label text-label-md">{micOn ? 'Mic On' : 'Muted'}</span>
              </button>

              <button
                type="button"
                onClick={toggleCamera}
                aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0"
              >
                <Icon
                  name={camOn ? 'videocam' : 'videocam_off'}
                  size={18}
                  className={camOn ? 'text-dark-primary' : 'text-dark-error'}
                />
                <span className="font-label text-label-md">{camOn ? 'Camera' : 'Cam Off'}</span>
              </button>

              <button
                type="button"
                onClick={toggleScreenShare}
                aria-label={sharing ? 'Stop screen sharing' : 'Start screen sharing'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl transition-opacity whitespace-nowrap shrink-0 ${
                  sharing
                    ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <Icon name={sharing ? 'stop_screen_share' : 'screen_share'} size={18} />
                <span className="font-label text-label-md">{sharing ? 'Sharing' : 'Share Screen'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (jitsiApiRef.current) toggleJitsiHand(jitsiApiRef.current);
                  onShowToast('Toggled your hand in Jitsi.');
                }}
                aria-label="Raise hand"
                className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="front_hand" size={18} />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="Call settings"
                className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="tune" size={18} />
              </button>

              {canEndForAll && (
                <button
                  type="button"
                  onClick={onEndCallForAll}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-error text-dark-on-error clay-btn-danger hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                >
                  <Icon name="no_meeting_room" size={17} />
                  <span className="font-label text-label-md">End for all</span>
                </button>
              )}

              <button
                type="button"
                onClick={onEndCall}
                aria-label="Leave call"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              >
                <Icon name="call_end" size={18} />
                <span className="font-label text-label-md">Leave</span>
              </button>
            </motion.div>
          </div>
        </section>
      </MotionMain>

      {/* 3. FULL-HEIGHT RIGHT SIDEBAR — LIVE CALL CHAT & PARTICIPANTS */}
      <MotionAside
        aria-label="Live call chat and participants"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">Call Room</h2>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill">
              <span className="font-label text-label-sm text-dark-tertiary tabular-nums">
                {activeCount} Active
              </span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-gutter-xs p-1 rounded-xl bg-dark-surface-container-lowest clay-inset">
            <button
              type="button"
              onClick={() => setRightTab('chat')}
              className={`py-1.5 rounded-lg text-center transition-colors ${
                rightTab === 'chat'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="font-label text-label-md">Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('people')}
              className={`py-1.5 rounded-lg text-center transition-colors ${
                rightTab === 'people'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="font-label text-label-md">People</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('watch')}
              className={`py-1.5 rounded-lg text-center transition-colors ${
                rightTab === 'watch'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="font-label text-label-md">Watch</span>
            </button>
          </div>

          {rightTab === 'watch' ? (
            <WatchPartyPanel
              enabled={watchPartyEnabled}
              canControl={canControlWatchParty}
              party={watchParty}
              onStart={onStartWatchParty}
              onControl={onControlWatchParty}
              onEnd={onEndWatchParty}
              onToast={onShowToast}
            />
          ) : (
            <>
              <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                    In Call
                  </span>
                  <span className="font-label text-label-sm text-dark-secondary">
                    {isVideoCall ? 'Voice + Video' : 'Voice only'}
                  </span>
                </div>
                <ul className="flex flex-col gap-gutter-xs">
                  <li className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <SafeImage
                        src={userAvatar}
                        alt={userSettings.displayName}
                        fallbackText="TK"
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <span className="font-label text-label-md text-dark-on-surface truncate">
                        {userSettings.displayName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-dark-secondary shrink-0">
                      {sharing && <Icon name="screen_share" size={15} />}
                      <Icon
                        name={micOn ? 'mic' : 'mic_off'}
                        size={15}
                        className={micOn ? 'text-online' : 'text-dark-error'}
                      />
                    </div>
                  </li>
                  {roster.map((participant) => (
                    <li key={participant.id} className="flex items-center justify-between py-1">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        {participant.avatar ? (
                          <SafeImage
                            src={participant.avatar}
                            alt={participant.name}
                            fallbackText={initialsFor(participant.name, participant.initials)}
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                            <span className="font-label text-label-sm">
                              {initialsFor(participant.name, participant.initials)}
                            </span>
                          </div>
                        )}
                        <span className="font-label text-label-md text-dark-on-surface truncate">
                          {participant.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-dark-on-surface-variant shrink-0">
                        {participant.isScreenSharing && (
                          <Icon name="screen_share" size={15} className="text-dark-secondary" />
                        )}
                        <Icon
                          name={participant.isMuted ? 'mic_off' : 'mic'}
                          size={15}
                          className={participant.isMuted ? 'text-dark-error' : 'text-online'}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </article>

              {rightTab === 'chat' ? (
                <div className="flex flex-col gap-gutter-md">
                  <h3 className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant px-gutter-xs">
                    Live Messages
                  </h3>
                  {visibleMessages.length === 0 ? (
                    <p className="font-body text-body-sm text-dark-on-surface-variant px-gutter-xs">
                      No call messages yet.
                    </p>
                  ) : (
                    visibleMessages.map((message) => (
                      <article key={message.id} className="flex items-start gap-gutter-sm">
                        {message.avatar ? (
                          <SafeImage
                            src={message.avatar}
                            alt={message.authorName}
                            fallbackText={initialsFor(message.authorName, message.initials)}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                            <span className="font-label text-label-sm">
                              {initialsFor(message.authorName, message.initials)}
                            </span>
                          </div>
                        )}
                        <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-gutter-xs">
                            <span className="font-label text-label-md text-dark-on-surface truncate">
                              {message.authorName}
                            </span>
                            <time className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums shrink-0">
                              {message.timestamp}
                            </time>
                          </div>
                          <p className="font-body text-body-sm text-dark-on-surface-variant mt-0.5">
                            {message.text}
                          </p>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              ) : (
                <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Jitsi connection
                  </span>
                  <span className="font-mono text-mono-sm text-dark-tertiary">
                    {mediaLabel}
                    {jitsiConfig?.configured ? ` · ${jitsiConfig.domain}` : ''}
                  </span>
                  {jitsiError && (
                    <span className="font-body text-body-sm text-dark-error">{jitsiError}</span>
                  )}
                </div>
              )}
            </>
          )}

          {rightTab !== 'watch' && (
            <div className="pt-gutter-sm border-t border-dark-outline-variant/50">
              <form
                onSubmit={handleSendCallMessage}
                className="flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Message in call..."
                  aria-label="Message in call"
                  className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
                />
                <button
                  type="button"
                  onClick={() => setDraft((prev) => `${prev}👍`)}
                  aria-label="Add emoji"
                  className="w-8 h-8 rounded-lg hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center shrink-0 transition-colors"
                >
                  <Icon name="sentiment_satisfied" size={18} />
                </button>
                <button
                  type="submit"
                  aria-label="Send call message"
                  className="w-8 h-8 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center shrink-0 transition-opacity"
                >
                  <Icon name="send" size={16} />
                </button>
              </form>
              <button
                type="button"
                onClick={onCopyInviteLink}
                className="mt-gutter-xs w-full py-gutter-xs rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm"
              >
                Copy Invite Link
              </button>
            </div>
          )}
        </div>
      </MotionAside>
    </>
  );
};
