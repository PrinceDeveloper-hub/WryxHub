import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { silk } from '@/lib/motion';
import { IMAGES } from '../data/mockData';
import type {
  CallParticipant,
  UserSettings,
  WatchPartyState,
  WebRTCRoomConfig,
  WorkspaceScreen,
} from '../types';
import type { CallIdentity } from '../lib/backend';
import { resolveCustomImage } from '../utils/imageLogic';
import { Icon } from '../components/Icon';
import { useCallEngine } from '../components/calling/CallEngineProvider';
import { WebRTCStage } from '../components/calling/WebRTCStage';
import type { WebRTCStageActions } from '../components/calling/WebRTCStage';
import { LocalMediaStage } from '../components/calling/LocalMediaStage';
import { WatchPartyPanel } from '../components/calling/WatchPartyPanel';
import { MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';
import { useGesture } from '@use-gesture/react';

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
  webRTCConfig?: WebRTCRoomConfig | null;
  watchPartyEnabled: boolean;
  watchParty?: WatchPartyState | null;
  canControlWatchParty: boolean;
  canEndForAll: boolean;
  remoteMessages?: CallMessage[];
  onSendChat?: (text: string) => void;
  onMediaChange?: (patch: {
    isMuted?: boolean;
    isCameraOn?: boolean;
    isScreenSharing?: boolean;
  }) => void;
  onHeartbeat?: () => void;
  onCallJoined?: () => void;
  onRefreshWebRTCConfig?: () => Promise<WebRTCRoomConfig | null>;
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
  webRTCConfig,
  watchPartyEnabled,
  watchParty,
  canControlWatchParty,
  canEndForAll,
  remoteMessages,
  onSendChat,
  onMediaChange,
  onHeartbeat,
  onCallJoined,
  onRefreshWebRTCConfig,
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
  const userAvatar = resolveCustomImage(userSettings.avatarUrl, IMAGES.avatarDefault);
  const isSelfParticipant = (person: CallParticipant) =>
    (Boolean(caller.email) &&
      person.email?.toLocaleLowerCase() === caller.email?.toLocaleLowerCase()) ||
    person.name.trim().toLocaleLowerCase() === caller.name.trim().toLocaleLowerCase();
  const roster = participants.filter(
    (person) => person.status !== 'left' && !isSelfParticipant(person)
  );
  const isVideoCall = callKind === 'video';
  const callEngine = useCallEngine();
  const [layoutMode, setLayoutMode] = useState<'screen' | 'grid'>(isVideoCall ? 'screen' : 'grid');
  const [micOn, setMicOn] = useState(!webRTCConfig?.startWithAudioMuted);
  const [camOn, setCamOn] = useState(isVideoCall && !webRTCConfig?.startWithVideoMuted);
  const [sharing, setSharing] = useState(false);
  const [mediaStatus, setMediaStatus] = useState<'connecting' | 'live' | 'error'>(
    webRTCConfig?.configured ? 'connecting' : 'error',
  );
  const [webRTCError, setWebRTCError] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'chat' | 'people' | 'watch'>('chat');
  const [callMessages, setCallMessages] = useState<CallMessage[]>([]);
  const [draft, setDraft] = useState('');

  const webRTCActionsRef = useRef<WebRTCStageActions | null>(null);
  const heartbeatRef = useRef(onHeartbeat);
  const refreshRef = useRef(onRefreshWebRTCConfig);
  const joinedRef = useRef(onCallJoined);
  heartbeatRef.current = onHeartbeat;
  refreshRef.current = onRefreshWebRTCConfig;
  joinedRef.current = onCallJoined;

  // The global engine owns the wall-clock timer so this view and PiP stay in
  // sync even when the route unmounts or the tab is throttled.

  useEffect(() => {
    if (!webRTCConfig?.roomName) return;
    setMicOn(!webRTCConfig.startWithAudioMuted);
    setCamOn(!webRTCConfig.startWithVideoMuted && callKind === 'video');
    setSharing(false);
    setMediaStatus(webRTCConfig.configured ? 'connecting' : 'error');
    setWebRTCError(
      webRTCConfig.configured ? null : 'WebRTC is not configured for this call.',
    );
  }, [
    callKind,
    webRTCConfig?.configured,
    webRTCConfig?.reason,
    webRTCConfig?.roomName,
    webRTCConfig?.startWithAudioMuted,
    webRTCConfig?.startWithVideoMuted,
  ]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      heartbeatRef.current?.();
      const expiresAt = webRTCConfig?.expiresAt;
      if (expiresAt && Date.now() / 1000 >= expiresAt - 600) {
        void refreshRef.current?.();
      }
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [webRTCConfig?.expiresAt]);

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
    const actions = webRTCActionsRef.current;
    if (actions) {
      void actions.toggleAudio().catch(() => setMicOn((prev) => !prev));
      return;
    }
    const next = !micOn;
    setMicOn(next);
    onMediaChange?.({ isMuted: !next });
  };

  const toggleCamera = () => {
    const actions = webRTCActionsRef.current;
    if (actions) {
      void actions.toggleVideo().catch(() => setCamOn((prev) => !prev));
      return;
    }
    const next = !camOn;
    setCamOn(next);
    onMediaChange?.({ isCameraOn: next });
  };

  const toggleScreenShare = () => {
    const actions = webRTCActionsRef.current;
    if (actions) {
      if (actions.isScreenSharing()) {
        void actions.stopScreenShare();
      } else {
        setLayoutMode('screen');
        void actions.startScreenShare();
      }
      return;
    }
    const next = !sharing;
    setLayoutMode(next ? 'screen' : layoutMode);
    setSharing(next);
    onMediaChange?.({ isScreenSharing: next });
  };

  const visibleMessages = callMessages.filter(
    (message) =>
      !searchQuery.trim() ||
      message.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      message.authorName.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const activeCount = roster.length + 1;
  const mediaLabel =
    mediaStatus === 'live'
      ? 'Connected'
      : mediaStatus === 'connecting'
        ? 'Connecting'
        : 'Media unavailable';

  // Right sidebar (chat/people/watch) drawer state for mobile
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const bind = useGesture({
    onDragEnd: ({ velocity: [velX] }) => {
      if (velX < -0.5 && rightDrawerOpen) {
        setRightDrawerOpen(false);
      }
    },
  }, { enabled: rightDrawerOpen });

  return (
    <>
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
          callTimer={callEngine.elapsedLabel}
          onEndCall={onEndCall}
        />

        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0 flex-wrap">
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container inline-flex items-center gap-1 shrink-0">
              <Icon name="sensors" size={14} filled />
              <span className="font-label text-label-sm">LIVE</span>
            </span>
            <div className="flex items-center gap-gutter-sm min-w-0 flex-wrap">
              <h1 className="font-title text-title-md text-dark-on-surface truncate">
                {roomTitle}
              </h1>
              {webRTCConfig?.configured && (
                <span className="font-mono text-mono-sm text-dark-secondary shrink-0 truncate hidden sm:inline">
                  WebRTC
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

          <div className="flex items-center gap-gutter-sm shrink-0 w-full sm:w-auto justify-end">
            {/* Mobile: Open right drawer (chat/people/watch) */}
            <button
              type="button"
              onClick={() => setRightDrawerOpen(true)}
              className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors sm:hidden"
              aria-label="Open call sidebar"
            >
              <Icon name="chat" size={20} />
            </button>
            <button
              type="button"
              onClick={toggleScreenShare}
              disabled={!webRTCConfig?.configured}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                sharing
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : !webRTCConfig?.configured
                    ? 'opacity-50 cursor-not-allowed'
                    : 'bg-dark-surface-container text-dark-on-surface-variant clay-pill hover:bg-dark-surface-container-high hover:text-dark-on-surface'
              }`}
            >
              <Icon name="present_to_all" size={16} />
              <span className="font-label text-label-md hidden sm:inline">
                {sharing ? 'Stop Sharing' : 'Screen Share'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                layoutMode === 'grid'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container text-dark-on-surface-variant clay-pill hover:bg-dark-surface-container-high hover:text-dark-on-surface'
              }`}
            >
              <Icon name="grid_view" size={16} />
              <span className="font-label text-label-md hidden sm:inline">Grid</span>
            </button>
          </div>
        </div>

        <section
          aria-label="Active WebRTC call and participant roster"
          className="flex-1 flex flex-col justify-between rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg gap-gutter-md"
        >
          <div className="relative rounded-2xl bg-dark-surface-container-lowest clay-card overflow-hidden">
            {webRTCConfig?.configured ? (
              <div className={isVideoCall && layoutMode === 'screen' ? 'h-[360px]' : 'h-[300px]'}>
                <WebRTCStage
                  config={webRTCConfig}
                  caller={caller}
                  participants={participants}
                  actionsRef={webRTCActionsRef}
                  onJoined={() => {
                    setMediaStatus('live');
                    setWebRTCError(null);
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
                    setWebRTCError(message);
                    setMediaStatus('error');
                    onShowToast(message);
                  }}
                />
              </div>
            ) : (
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
                  WebRTC is not available for this call. Connect Supabase (VITE_SUPABASE_URL)
                  and allow camera or microphone access to join with media.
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

          <div className="pt-gutter-sm border-t border-dark-outline-variant/50 flex items-center justify-center">
            <motion.div
              {...silk.entrance}
              className="inline-flex flex-wrap items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-2xl bg-dark-surface-container-lowest clay-inset"
            >
              <button
                type="button"
                onClick={toggleMic}
                aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl transition-colors shrink-0 min-w-[44px] min-h-[44px] ${
                  micOn
                    ? 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                    : 'bg-dark-error-container text-dark-on-error-container clay-btn-danger'
                }`}
              >
                <Icon name={micOn ? 'mic' : 'mic_off'} size={20} className={micOn ? 'text-online' : ''} />
                <span className="font-label text-label-md hidden lg:inline">{micOn ? 'Mic On' : 'Muted'}</span>
              </button>

              <button
                type="button"
                onClick={toggleCamera}
                aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors shrink-0 min-w-[44px] min-h-[44px]"
              >
                <Icon
                  name={camOn ? 'videocam' : 'videocam_off'}
                  size={20}
                  className={camOn ? 'text-dark-primary' : 'text-dark-error'}
                />
                <span className="font-label text-label-md hidden lg:inline">{camOn ? 'Camera' : 'Cam Off'}</span>
              </button>

              <button
                type="button"
                onClick={toggleScreenShare}
                disabled={!webRTCConfig?.configured}
                aria-label={sharing ? 'Stop screen sharing' : 'Start screen sharing'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl transition-opacity shrink-0 min-w-[44px] min-h-[44px] ${
                  sharing
                    ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90'
                    : !webRTCConfig?.configured
                      ? 'opacity-50 cursor-not-allowed'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <Icon name={sharing ? 'stop_screen_share' : 'screen_share'} size={20} />
                <span className="font-label text-label-md hidden lg:inline">{sharing ? 'Sharing' : 'Share Screen'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSendChat?.('✋ raised a hand');
                  onShowToast('Raise hand sent to the call.');
                }}
                aria-label="Raise hand"
                className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="front_hand" size={20} />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="Call settings"
                className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="tune" size={20} />
              </button>

              {canEndForAll && (
                <button
                  type="button"
                  onClick={onEndCallForAll}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-error text-dark-on-error clay-btn-danger hover:opacity-95 transition-opacity shrink-0 min-w-[44px] min-h-[44px]"
                >
                  <Icon name="no_meeting_room" size={18} />
                  <span className="font-label text-label-md hidden lg:inline">End for all</span>
                </button>
              )}

              <button
                type="button"
                onClick={onEndCall}
                aria-label="Leave call"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity shrink-0 min-w-[44px] min-h-[44px]"
              >
                <Icon name="call_end" size={20} />
                <span className="font-label text-label-md hidden lg:inline">Leave</span>
              </button>
            </motion.div>
          </div>
        </section>
      </MotionMain>

      {/* Desktop sidebar (lg+) */}
      <aside
        aria-label="Live call chat and participants"
        className="hidden lg:flex lg:flex-col lg:justify-between lg:gap-gutter-lg lg:rounded-2xl lg:bg-dark-surface-container-low lg:clay-panel lg:p-gutter-lg lg:w-80 lg:flex-shrink-0"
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
              className={`py-2.5 rounded-lg text-center transition-colors min-h-[44px] flex items-center justify-center gap-1 ${
                rightTab === 'chat'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <Icon name="chat" size={18} className="shrink-0" />
              <span className="font-label text-label-md hidden sm:inline">Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('people')}
              className={`py-2.5 rounded-lg text-center transition-colors min-h-[44px] flex items-center justify-center gap-1 ${
                rightTab === 'people'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <Icon name="people" size={18} className="shrink-0" />
              <span className="font-label text-label-md hidden sm:inline">People</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('watch')}
              className={`py-2.5 rounded-lg text-center transition-colors min-h-[44px] flex items-center justify-center gap-1 ${
                rightTab === 'watch'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <Icon name="visibility" size={18} className="shrink-0" />
              <span className="font-label text-label-md hidden sm:inline">Watch</span>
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
                  <li className="flex items-center justify-between py-1.5 min-h-[44px]">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <SafeImage
                        src={userAvatar}
                        alt={userSettings.displayName}
                        fallbackText="TK"
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                      <span className="font-label text-label-md text-dark-on-surface truncate">
                        {userSettings.displayName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-dark-secondary shrink-0">
                      {sharing && <Icon name="screen_share" size={16} />}
                      <Icon
                        name={micOn ? 'mic' : 'mic_off'}
                        size={16}
                        className={micOn ? 'text-online' : 'text-dark-error'}
                      />
                    </div>
                  </li>
                  {roster.map((participant) => (
                    <li key={participant.id} className="flex items-center justify-between py-1.5 min-h-[44px]">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        {participant.avatar ? (
                          <SafeImage
                            src={participant.avatar}
                            alt={participant.name}
                            fallbackText={initialsFor(participant.name, participant.initials)}
                            className="w-9 h-9 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                            <span className="font-label text-label-sm">
                              {initialsFor(participant.name, participant.initials)}
                            </span>
                          </div>
                        )}
                        <span className="font-label text-label-md text-dark-on-surface truncate">
                          {participant.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-dark-on-surface-variant shrink-0">
                        {participant.isScreenSharing && (
                          <Icon name="screen_share" size={16} className="text-dark-secondary" />
                        )}
                        <Icon
                          name={participant.isMuted ? 'mic_off' : 'mic'}
                          size={16}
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
                      <article key={message.id} className="flex items-start gap-gutter-sm py-1">
                        {message.avatar ? (
                          <SafeImage
                            src={message.avatar}
                            alt={message.authorName}
                            fallbackText={initialsFor(message.authorName, message.initials)}
                            className="w-9 h-9 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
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
                    WebRTC connection
                  </span>
                  <span className="font-mono text-mono-sm text-dark-tertiary">
                    {mediaLabel}
                    {webRTCConfig?.configured ? ` · WebRTC` : ''}
                  </span>
                  {webRTCError && (
                    <span className="font-body text-body-sm text-dark-error">{webRTCError}</span>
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
                  className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-2 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
                />
                <button
                  type="button"
                  onClick={() => setDraft((prev) => `${prev}👍`)}
                  aria-label="Add emoji"
                  className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center shrink-0 transition-colors"
                >
                  <Icon name="sentiment_satisfied" size={20} />
                </button>
                <button
                  type="submit"
                  aria-label="Send call message"
                  className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center shrink-0 transition-opacity"
                >
                  <Icon name="send" size={18} />
                </button>
              </form>
              <button
                type="button"
                onClick={onCopyInviteLink}
                className="mt-gutter-xs w-full py-2.5 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm min-h-[44px]"
              >
                Copy Invite Link
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile drawer for chat/people/watch (overlay) */}
      <AnimatePresence>
        {rightDrawerOpen && (
          <motion.div
            {...silk.backdrop}
            className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm"
            onClick={() => setRightDrawerOpen(false)}
          >
            <motion.div
              {...silk.drawerRight}
              className="fixed right-0 top-0 h-full w-full max-w-sm bg-dark-surface-container-low clay-panel shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div {...bind()} ref={drawerRef} className="flex flex-col h-full min-h-0">
            <div className="flex items-center justify-between p-gutter-md border-b border-dark-outline-variant/50">
              <h2 className="font-headline text-headline-md text-dark-on-surface">Call Room</h2>
              <button
                type="button"
                onClick={() => setRightDrawerOpen(false)}
                className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
                aria-label="Close sidebar"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-gutter-md">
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
                      <li className="flex items-center justify-between py-1.5 min-h-[44px]">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <SafeImage
                            src={userAvatar}
                            alt={userSettings.displayName}
                            fallbackText="TK"
                            className="w-9 h-9 rounded-full object-cover shrink-0"
                          />
                          <span className="font-label text-label-md text-dark-on-surface truncate">
                            {userSettings.displayName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-dark-secondary shrink-0">
                          {sharing && <Icon name="screen_share" size={16} />}
                          <Icon
                            name={micOn ? 'mic' : 'mic_off'}
                            size={16}
                            className={micOn ? 'text-online' : 'text-dark-error'}
                          />
                        </div>
                      </li>
                      {roster.map((participant) => (
                        <li key={participant.id} className="flex items-center justify-between py-1.5 min-h-[44px]">
                          <div className="flex items-center gap-gutter-sm min-w-0">
                            {participant.avatar ? (
                              <SafeImage
                                src={participant.avatar}
                                alt={participant.name}
                                fallbackText={initialsFor(participant.name, participant.initials)}
                                className="w-9 h-9 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                                <span className="font-label text-label-sm">
                                  {initialsFor(participant.name, participant.initials)}
                                </span>
                              </div>
                            )}
                            <span className="font-label text-label-md text-dark-on-surface truncate">
                              {participant.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-dark-on-surface-variant shrink-0">
                            {participant.isScreenSharing && (
                              <Icon name="screen_share" size={16} className="text-dark-secondary" />
                            )}
                            <Icon
                              name={participant.isMuted ? 'mic_off' : 'mic'}
                              size={16}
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
                          <article key={message.id} className="flex items-start gap-gutter-sm py-1">
                            {message.avatar ? (
                              <SafeImage
                                src={message.avatar}
                                alt={message.authorName}
                                fallbackText={initialsFor(message.authorName, message.initials)}
                                className="w-9 h-9 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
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
                        WebRTC connection
                      </span>
                      <span className="font-mono text-mono-sm text-dark-tertiary">
                        {mediaLabel}
                        {webRTCConfig?.configured ? ` · WebRTC` : ''}
                      </span>
                      {webRTCError && (
                        <span className="font-body text-body-sm text-dark-error">{webRTCError}</span>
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
                      className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-2 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
                    />
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => `${prev}👍`)}
                      aria-label="Add emoji"
                      className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center shrink-0 transition-colors"
                    >
                      <Icon name="sentiment_satisfied" size={20} />
                    </button>
                    <button
                      type="submit"
                      aria-label="Send call message"
                      className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center shrink-0 transition-opacity"
                    >
                      <Icon name="send" size={18} />
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={onCopyInviteLink}
                    className="mt-gutter-xs w-full py-2.5 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm min-h-[44px]"
                  >
                    Copy Invite Link
                  </button>
                </div>
              )}
            </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
};