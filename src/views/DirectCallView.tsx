import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type {
  CallParticipant,
  FriendProfile,
  UserSettings,
  WebRTCRoomConfig,
  WorkspaceScreen,
} from '../types';
import { resolvePresence } from '../utils/username';
import type { CallIdentity } from '../lib/backend';
import { formatCallTimer } from '../utils/workspaceLogic';
import { resolveCustomImage } from '../utils/imageLogic';
import { Icon } from '../components/Icon';
import { WebRTCStage } from '../components/calling/WebRTCStage';
import type { WebRTCStageActions } from '../components/calling/WebRTCStage';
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

interface DirectCallViewProps {
  roomTitle: string;
  callKind: 'voice' | 'video';
  participants: CallParticipant[];
  friends?: FriendProfile[];
  userSettings: UserSettings;
  caller: CallIdentity;
  webRTCConfig?: WebRTCRoomConfig | null;
  answered?: boolean;
  remoteMessages?: CallMessage[];
  onSendChat?: (text: string) => void;
  onMediaChange?: (patch: {
    isMuted?: boolean;
    isCameraOn?: boolean;
    isScreenSharing?: boolean;
  }) => void;
  onHeartbeat?: () => void;
  onCallJoined?: () => void;
  onCopyInviteLink: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onEndCall: () => void;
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

export const DirectCallView: React.FC<DirectCallViewProps> = ({
  roomTitle,
  callKind,
  participants,
  friends = [],
  userSettings,
  caller,
  webRTCConfig,
  answered = false,
  remoteMessages,
  onSendChat,
  onMediaChange,
  onHeartbeat,
  onCallJoined,
  onCopyInviteLink,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onEndCall,
  onNavigate,
  onShowToast,
}) => {
  const userAvatar = resolveCustomImage(userSettings.avatarUrl, '');
  const isVideoCall = callKind === 'video';
  const selfMatches = (person: CallParticipant) =>
    (Boolean(caller.email) &&
      person.email?.toLocaleLowerCase() === caller.email?.toLocaleLowerCase()) ||
    person.name.trim().toLocaleLowerCase() === caller.name.trim().toLocaleLowerCase();
  const remoteParticipants = participants.filter(
    (person) => person.status !== 'left' && !selfMatches(person)
  );
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micOn, setMicOn] = useState(!webRTCConfig?.startWithAudioMuted);
  const [camOn, setCamOn] = useState(isVideoCall && !webRTCConfig?.startWithVideoMuted);
  const [sharing, setSharing] = useState(false);
  const [rightDrawer, setRightDrawer] = useState<'chat' | 'none'>('chat');
  const [callMessages, setCallMessages] = useState<CallMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [mediaStatus, setMediaStatus] = useState<'connecting' | 'live' | 'error'>(
    webRTCConfig?.configured ? 'connecting' : 'error',
  );
  const [webRTCError, setWebRTCError] = useState<string | null>(null);

  const webRTCActionsRef = useRef<WebRTCStageActions | null>(null);
  const heartbeatRef = useRef(onHeartbeat);
  heartbeatRef.current = onHeartbeat;

  const useWebRTC = Boolean(webRTCConfig?.configured && webRTCConfig?.roomName);
  const stageMounted = useWebRTC && answered;

  // The duration counts connected time only. While the call is ringing the
  // clock stays at 00:00 and the UI shows "Ringing…".
  useEffect(() => {
    if (!answered) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [answered]);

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

  // Keep server-side presence fresh while the direct call screen is open.
  useEffect(() => {
    if (!answered) return;
    heartbeatRef.current?.();
    const timer = window.setInterval(() => heartbeatRef.current?.(), 15_000);
    return () => window.clearInterval(timer);
  }, [answered]);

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
    if (!actions) {
      onShowToast(
        webRTCConfig?.configured
          ? 'Microphone starts once the call connects.'
          : 'Live media needs a Convex deployment (VITE_CONVEX_URL).'
      );
      return;
    }
    void actions.toggleAudio().catch(() => setMicOn((prev) => !prev));
  };

  const toggleCamera = () => {
    const actions = webRTCActionsRef.current;
    if (!actions) {
      onShowToast(
        webRTCConfig?.configured
          ? 'Camera starts once the call connects.'
          : 'Live media needs a Convex deployment (VITE_CONVEX_URL).'
      );
      return;
    }
    void actions.toggleVideo().catch(() => setCamOn((prev) => !prev));
  };

  const toggleScreenShare = () => {
    const actions = webRTCActionsRef.current;
    if (!actions) {
      onShowToast(
        webRTCConfig?.configured
          ? 'Screen sharing starts once the call connects.'
          : 'Live media needs a Convex deployment (VITE_CONVEX_URL).'
      );
      return;
    }
    if (actions.isScreenSharing()) {
      void actions.stopScreenShare();
    } else {
      void actions.startScreenShare();
    }
  };

  const visibleMessages = callMessages.filter(
    (m) =>
      !searchQuery.trim() ||
      m.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.authorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const otherParticipant = remoteParticipants[0];
  const otherInitials = initialsFor(otherParticipant?.name ?? 'Unknown', otherParticipant?.initials);
  const otherAvatar = otherParticipant?.avatar;
  const remoteFriend = otherParticipant
    ? friends.find(
        (friend) =>
          friend.name.trim().toLowerCase() === otherParticipant.name.trim().toLowerCase() ||
          friend.email.trim().toLowerCase() === (otherParticipant.email ?? '').trim().toLowerCase()
      )
    : undefined;
  // One presence call drives both the dot and the label so they can never
  // contradict (stale "online" rows demote to offline + last seen).
  const remotePresenceInfo = resolvePresence(
    remoteFriend?.status ?? 'offline',
    remoteFriend?.lastSeenAt
  );
  const remotePresence = remotePresenceInfo.label;
  const remoteDot =
    remotePresenceInfo.status === 'online'
      ? 'bg-online'
      : remotePresenceInfo.status === 'idle'
        ? 'bg-amber-400'
        : remotePresenceInfo.status === 'dnd'
          ? 'bg-dark-error'
          : 'bg-dark-outline-variant';

  // Chat drawer gesture handling for swipe to dismiss
  const drawerRef = useRef<HTMLDivElement>(null);
  const bind = useGesture({
    onDragEnd: ({ velocity: [velX] }) => {
      if (velX > 0.5 && rightDrawer === 'chat') {
        setRightDrawer('none');
      }
    },
  }, { enabled: rightDrawer === 'chat' });

  return (
    <>
      <MotionMain className="flex flex-col gap-gutter-md min-w-0 h-full">
        <TopHeader
          searchPlaceholder="Search anything..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => setRightDrawer('chat')}
          onStartMeeting={() => onNavigate('dashboard')}
          inCall
          callTimer={answered ? formatCallTimer(elapsedSec) : 'Ringing…'}
          onEndCall={onEndCall}
        />

        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0 flex-wrap">
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container inline-flex items-center gap-1 shrink-0">
              <Icon name="sensors" size={14} filled />
              <span className="font-label text-label-sm">
                {!answered
                  ? 'Ringing…'
                  : mediaStatus === 'connecting'
                    ? 'Connecting...'
                    : mediaStatus === 'live'
                      ? 'LIVE (WebRTC)'
                      : 'Media unavailable'}
              </span>
            </span>
            <h1 className="font-title text-title-md text-dark-on-surface truncate">{roomTitle}</h1>
            {otherParticipant && (
              <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill subtle-scroll shrink-0">
                <span className={`w-2 h-2 rounded-full ${remoteDot}`} aria-hidden="true" />
                <span className="font-label text-label-sm text-dark-on-surface-variant hidden sm:inline">
                  {remotePresence}
                </span>
              </span>
            )}
            {webRTCError && (
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-error-container text-dark-on-error-container font-label text-label-sm shrink-0">
                {webRTCError}
              </span>
            )}
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={toggleScreenShare}
              disabled={!useWebRTC}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                sharing
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : !useWebRTC
                    ? 'opacity-50 cursor-not-allowed'
                    : 'bg-dark-surface-container text-dark-on-surface-variant clay-pill hover:bg-dark-surface-container-high hover:text-dark-on-surface'
              }`}
            >
              <Icon name="present_to_all" size={15} />
              <span className="font-label text-label-md hidden sm:inline">{sharing ? 'Stop Sharing' : 'Screen Share'}</span>
            </button>
          </div>
        </div>

        <section
          aria-label="Direct call"
          className="flex-1 flex flex-col justify-between rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg gap-gutter-md"
        >
          <div className="relative flex-1 flex items-center justify-center min-h-[320px]">
            {stageMounted && webRTCConfig ? (
              <div className="absolute inset-0 overflow-hidden rounded-xl bg-dark-surface-container-lowest">
                <WebRTCStage
                  config={webRTCConfig}
                  caller={caller}
                  participants={participants}
                  actionsRef={webRTCActionsRef}
                  onJoined={() => {
                    setMediaStatus('live');
                    setWebRTCError(null);
                    onCallJoined?.();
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
              <div className="flex flex-col items-center gap-gutter-lg text-center px-gutter-md">
                <div className="relative">
                  <div
                    className={`w-36 h-36 sm:w-40 sm:h-40 md:w-48 md:h-48 lg:w-56 lg:h-56 rounded-full bg-dark-secondary-container flex items-center justify-center ring-4 transition-shadow ${
                      answered && micOn
                        ? 'ring-online shadow-[0_0_0_10px_rgba(52,211,153,0.18)] animate-pulse'
                        : 'ring-dark-primary-container/50'
                    }`}
                  >
                    {otherAvatar ? (
                      <SafeImage
                        src={otherAvatar}
                        alt={otherParticipant?.name ?? ''}
                        fallbackText={otherInitials}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <span className="font-headline text-headline-lg sm:text-headline-xl md:text-headline-2xl lg:text-headline-3xl text-dark-on-secondary-container">{otherInitials}</span>
                    )}
                  </div>
                  {answered && !useWebRTC && (
                    <motion.div
                      animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
                      transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute -inset-2 rounded-full border-2 border-dark-primary-container/50"
                    />
                  )}
                </div>
                <div className="max-w-xs text-center">
                  <h2 className="font-title text-title-lg sm:text-title-xl text-dark-on-surface truncate">
                    {otherParticipant?.name ?? 'Unknown'}
                  </h2>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                    {!answered
                      ? 'Ringing…'
                      : mediaStatus === 'connecting'
                        ? 'Connecting...'
                        : mediaStatus === 'live'
                          ? 'Connected (WebRTC)'
                          : useWebRTC
                            ? 'Waiting for media…'
                            : 'Demo mode · no live media'}
                  </span>
                </div>
              </div>
            )}

            <div className="absolute top-3 left-3 right-3 inline-flex items-center gap-gutter-sm px-gutter-md py-1.5 rounded-full bg-dark-surface-container-lowest/90 border border-dark-secondary/40 clay-pill pointer-events-none">
              <Icon name={isVideoCall ? 'videocam' : 'headphones'} size={15} className="text-dark-secondary" />
              <span className="font-label text-label-md text-dark-on-surface hidden sm:inline">
                Direct {isVideoCall ? 'Video' : 'Voice'} Call
              </span>
              <span className="font-label text-label-sm text-dark-on-surface sm:hidden">
                {isVideoCall ? 'Video' : 'Voice'}
              </span>
            </div>
          </div>

          <div className="pt-gutter-sm border-t border-dark-outline-variant/50 flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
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

              {isVideoCall && (
                <button
                  type="button"
                  onClick={toggleCamera}
                  aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors shrink-0 min-w-[44px] min-h-[44px]"
                >
                  <Icon name={camOn ? 'videocam' : 'videocam_off'} size={20} className={camOn ? 'text-dark-primary' : 'text-dark-error'} />
                  <span className="font-label text-label-md hidden lg:inline">{camOn ? 'Camera' : 'Cam Off'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleScreenShare}
                disabled={!useWebRTC}
                aria-label={sharing ? 'Stop screen sharing' : 'Start screen sharing'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl transition-opacity shrink-0 min-w-[44px] min-h-[44px] ${
                  sharing
                    ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90'
                    : !useWebRTC
                      ? 'opacity-50 cursor-not-allowed'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <Icon name={sharing ? 'stop_screen_share' : 'screen_share'} size={20} />
                <span className="font-label text-label-md hidden lg:inline">{sharing ? 'Sharing' : 'Share Screen'}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="Call settings"
                className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="tune" size={20} />
              </button>

              <button
                type="button"
                onClick={onEndCall}
                aria-label="End call"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity shrink-0 min-w-[44px] min-h-[44px]"
              >
                <Icon name="call_end" size={20} />
                <span className="font-label text-label-md hidden lg:inline">End Call</span>
              </button>
            </motion.div>
          </div>
        </section>
      </MotionMain>

      <AnimatePresence>
        {rightDrawer === 'chat' && (
          <motion.aside
            ref={drawerRef}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="fixed inset-y-0 right-0 z-40 lg:relative lg:static lg:z-auto w-full lg:w-[320px] max-w-sm flex flex-col bg-dark-surface-container-low clay-panel border-l border-dark-outline-variant/50"
          >
            <div {...bind()} className="flex flex-col h-full touch-none">
              <div className="flex items-center justify-between p-gutter-md border-b border-dark-outline-variant/40">
                <h3 className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">Chat</h3>
                <button
                  type="button"
                  onClick={() => setRightDrawer('none')}
                  className="lg:hidden w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg hover:bg-dark-surface-container text-dark-on-surface-variant flex items-center justify-center"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-gutter-md">
                {visibleMessages.length === 0 ? (
                  <p className="font-body text-body-sm text-dark-on-surface-variant text-center py-gutter-xl">No messages yet.</p>
                ) : (
                  visibleMessages.map((message) => (
                    <article key={message.id} className="flex items-start gap-gutter-sm mb-gutter-sm">
                      <div className="w-8 h-8 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                        <span className="font-label text-label-sm">{message.authorName.slice(0, 2).toUpperCase()}</span>
                      </div>
                      <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-gutter-xs">
                          <span className="font-label text-label-md text-dark-on-surface truncate">{message.authorName}</span>
                          <time className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums shrink-0">{message.timestamp}</time>
                        </div>
                        <p className="font-body text-body-sm text-dark-on-surface-variant mt-0.5">{message.text}</p>
                      </div>
                    </article>
                  ))
                )}
              </div>

              <div className="p-gutter-md border-t border-dark-outline-variant/40">
                <form onSubmit={handleSendCallMessage} className="flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Message..."
                    aria-label="Message"
                    className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
                  />
                  <button type="submit" aria-label="Send message" className="w-10 h-10 min-w-[44px] min-h-[44px] rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center shrink-0">
                    <Icon name="send" size={18} />
                  </button>
                </form>
                <button
                  type="button"
                  onClick={onCopyInviteLink}
                  className="mt-gutter-xs w-full py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm min-h-[44px]"
                >
                  Copy Invite Link
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {rightDrawer === 'none' && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => setRightDrawer('chat')}
            className="fixed bottom-gutter-lg right-gutter-lg lg:hidden z-50 w-12 h-12 min-w-[48px] min-h-[48px] rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary shadow-xl flex items-center justify-center"
          >
            <Icon name="chat" size={24} />
            {visibleMessages.filter((m) => m.authorName !== userSettings.displayName).length > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-dark-error text-[10px] font-label flex items-center justify-center">
                {visibleMessages.filter((m) => m.authorName !== userSettings.displayName).length}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}