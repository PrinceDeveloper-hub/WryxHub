import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type {
  CallParticipant,
  FriendProfile,
  JitsiRoomConfig,
  UserSettings,
  WorkspaceScreen,
} from '../types';
import { presenceLabel } from '../utils/username';
import type { CallIdentity } from '../lib/backend';
import { formatCallTimer } from '../utils/workspaceLogic';
import { resolveCustomImage } from '../utils/imageLogic';
import { Icon } from '../components/Icon';
import { MotionMain } from '../components/MotionShell';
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

interface DirectCallViewProps {
  roomTitle: string;
  callKind: 'voice' | 'video';
  participants: CallParticipant[];
  /** Live friends list for remote presence labels. */
  friends?: FriendProfile[];
  userSettings: UserSettings;
  caller: CallIdentity;
  jitsiConfig?: JitsiRoomConfig | null;
  /** True only after the receiver accepted: the timer starts then. */
  answered?: boolean;
  remoteMessages?: CallMessage[];
  onSendChat?: (text: string) => void;
  onMediaChange?: (patch: {
    isMuted?: boolean;
    isCameraOn?: boolean;
    isScreenSharing?: boolean;
  }) => void;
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

/** Local WebRTC peer connection for direct 1-on-1 fallback. */
function useLocalPeerConnection(
  localVideoRef: React.RefObject<HTMLVideoElement | null>,
  remoteVideoRef: React.RefObject<HTMLVideoElement | null>,
  isCaller: boolean,
  onConnected: () => void,
  onDisconnected: () => void,
  externalLocalStreamRef: React.MutableRefObject<MediaStream | null>,
  externalPcRef: React.MutableRefObject<RTCPeerConnection | null>
) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanup = () => {
    externalLocalStreamRef.current?.getTracks().forEach((t) => t.stop());
    externalLocalStreamRef.current = null;
    externalPcRef.current?.close();
    externalPcRef.current = null;
    setConnected(false);
    setConnecting(false);
  };

  const start = async (kind: 'voice' | 'video') => {
    if (externalPcRef.current) return;
    try {
      setError(null);
      setConnecting(true);

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: kind === 'video',
      });
      externalLocalStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.muted = true;
        await localVideoRef.current.play().catch(() => {});
      }

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      });
      externalPcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      pc.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
          remoteVideoRef.current.muted = true;
          remoteVideoRef.current.play().catch(() => {});
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          // In a real app, signal this candidate via Convex
          console.debug('[direct-call] ICE candidate', event.candidate);
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setConnected(true);
          setConnecting(false);
          onConnected();
        } else if (['failed', 'disconnected', 'closed'].includes(state)) {
          setConnected(false);
          setConnecting(false);
          onDisconnected();
        }
      };

      if (isCaller) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        // Simulate remote answer for demo
        setTimeout(async () => {
          try {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await pc.setRemoteDescription(
              new RTCSessionDescription({ type: 'answer', sdp: answer.sdp || '' })
            );
          } catch (e) {
            console.warn('[direct-call] simulated answer failed', e);
          }
        }, 500);
      }

      if (!isCaller) {
        setTimeout(async () => {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await pc.setRemoteDescription(
              new RTCSessionDescription({ type: 'offer', sdp: offer.sdp || '' })
            );
          } catch (e) {
            console.warn('[direct-call] simulated offer/answer failed', e);
          }
        }, 300);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not access local media.';
      setError(message);
      setConnecting(false);
      onDisconnected();
    }
  };

  const stop = () => {
    cleanup();
    onDisconnected();
  };

  return { connected, connecting, error, start, stop };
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
  jitsiConfig,
  answered = false,
  remoteMessages,
  onSendChat,
  onMediaChange,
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
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micOn, setMicOn] = useState(!jitsiConfig?.startWithAudioMuted);
  const [camOn, setCamOn] = useState(isVideoCall && !jitsiConfig?.startWithVideoMuted);
  const [sharing, setSharing] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [rightDrawer, setRightDrawer] = useState<'chat' | 'none'>('chat');
  const [callMessages, setCallMessages] = useState<CallMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [mediaMode, setMediaMode] = useState<'jitsi' | 'local' | 'none'>('none');

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const isCaller = participants.length > 0; // simplified: if we have participants, we initiated

  const useJitsi = Boolean(jitsiConfig?.configured && jitsiConfig?.domain && jitsiConfig?.token);
  const useLocalFallback = !useJitsi && isVideoCall;

  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  const {
    connecting: localConnecting,
    error: localError,
    start: startLocal,
    stop: stopLocal,
  } = useLocalPeerConnection(
    localVideoRef,
    remoteVideoRef,
    isCaller,
    () => {
      setMediaMode('local');
      onCallJoined?.();
    },
    () => {
      setMediaMode('none');
    },
    localStreamRef,
    pcRef
  );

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

  // Auto-start local WebRTC when no Jitsi config available
  useEffect(() => {
    if (useLocalFallback && mediaMode === 'none') {
      startLocal(callKind);
    }
    return () => {
      if (mediaMode === 'local') stopLocal();
    };
  }, [useLocalFallback, mediaMode, callKind]);

  // Switch to Jitsi if it becomes available
  useEffect(() => {
    if (useJitsi && mediaMode !== 'jitsi') {
      if (mediaMode === 'local') stopLocal();
      setMediaMode('jitsi');
      onCallJoined?.();
    }
  }, [useJitsi]);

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
    if (mediaMode === 'local' && localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = next));
    }
    onMediaChange?.({ isMuted: !next });
  };

  const toggleCamera = () => {
    const next = !camOn;
    setCamOn(next);
    setShowVideo(next || sharing);
    if (mediaMode === 'local' && localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => (t.enabled = next));
    }
    onMediaChange?.({ isCameraOn: next });
  };

  const toggleScreenShare = async () => {
    const next = !sharing;
    setSharing(next);
    setShowVideo(next || camOn);
    if (mediaMode === 'local') {
      try {
        if (next) {
          const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
          const screenTrack = screenStream.getVideoTracks()[0];
          const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) await sender.replaceTrack(screenTrack);
          screenTrack.onended = () => {
            setSharing(false);
            setShowVideo(camOn);
            toggleScreenShare();
          };
        } else if (localStreamRef.current) {
          const videoTrack = localStreamRef.current.getVideoTracks()[0];
          const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === 'video');
          if (sender && videoTrack) await sender.replaceTrack(videoTrack);
        }
        onMediaChange?.({ isScreenSharing: next });
      } catch {
        setSharing(false);
        setShowVideo(camOn);
        onShowToast('Screen share cancelled or unavailable.');
      }
    }
    onMediaChange?.({ isScreenSharing: next });
  };

  const visibleMessages = callMessages.filter(
    (m) =>
      !searchQuery.trim() ||
      m.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.authorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const otherParticipant = participants[0];
  const otherInitials = initialsFor(otherParticipant?.name ?? 'Unknown', otherParticipant?.initials);
  const otherAvatar = otherParticipant?.avatar;
  const remoteFriend = otherParticipant
    ? friends.find(
        (friend) =>
          friend.name.trim().toLowerCase() === otherParticipant.name.trim().toLowerCase() ||
          friend.email.trim().toLowerCase() === (otherParticipant.email ?? '').trim().toLowerCase()
      )
    : undefined;
  const remotePresence = presenceLabel(remoteFriend?.status ?? 'offline', remoteFriend?.lastSeenAt);
  const remoteDot =
    remoteFriend?.status === 'online'
      ? 'bg-online'
      : remoteFriend?.status === 'idle'
        ? 'bg-amber-400'
        : 'bg-dark-outline-variant';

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

        {/* Call Status Bar */}
        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container inline-flex items-center gap-1 shrink-0">
              <Icon name="sensors" size={14} filled />
              <span className="font-label text-label-sm">
                {!answered
                  ? 'Ringing…'
                  : localConnecting
                  ? 'Connecting...'
                  : mediaMode === 'jitsi'
                  ? 'LIVE (Jitsi)'
                  : mediaMode === 'local'
                  ? 'LIVE (P2P)'
                  : 'Connected'}
              </span>
            </span>
            <h1 className="font-title text-title-md text-dark-on-surface truncate">{roomTitle}</h1>
            {otherParticipant && (
              <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill subtle-scroll shrink-0">
                <span className={`w-2 h-2 rounded-full ${remoteDot}`} aria-hidden="true" />
                <span className="font-label text-label-sm text-dark-on-surface-variant">
                  {remotePresence}
                </span>
              </span>
            )}
            {localError && (
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-error-container text-dark-on-error-container font-label text-label-sm shrink-0">
                {localError}
              </span>
            )}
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
              <span className="font-label text-label-md">{sharing ? 'Stop Sharing' : 'Screen Share'}</span>
            </button>
          </div>
        </div>

        {/* Main Call Stage */}
        <section
          aria-label="Direct call"
          className="flex-1 flex flex-col justify-between rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg gap-gutter-md"
        >
          <div className="relative flex-1 flex items-center justify-center min-h-[320px]">
            {/* Remote video - large */}
            {showVideo && (
              <>
                {mediaMode === 'jitsi' && jitsiConfig?.configured ? (
                  <div className="absolute inset-0 rounded-xl overflow-hidden bg-dark-surface-container-lowest">
                    <iframe
                      src={`https://${jitsiConfig.domain}/${jitsiConfig.roomName}?jwt=${jitsiConfig.token}&userInfo.displayName=${encodeURIComponent(caller.name)}&configOverwrite={"prejoinPageEnabled":false,"disableDeepLinking":true}`}
                      title="Jitsi Call"
                      className="w-full h-full border-0"
                      allow="camera; microphone; fullscreen; display-capture"
                    />
                  </div>
                ) : mediaMode === 'local' ? (
                  <div className="absolute inset-0 rounded-xl overflow-hidden bg-black">
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-dark-surface-container-lowest rounded-xl">
                    <div className="text-center p-gutter-xl">
                      <Icon name={isVideoCall ? 'videocam' : 'headphones'} size={48} className="text-dark-secondary mx-auto mb-gutter-sm" />
                      <span className="font-title text-title-md text-dark-on-surface block">
                        {!answered ? 'Ringing…' : localConnecting ? 'Connecting...' : 'Connected'}
                      </span>
                    </div>
                  </div>
                )}
                {/* Local preview - PiP */}
                {mediaMode === 'local' && localStreamRef.current && (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute bottom-4 right-4 w-40 h-40 sm:w-48 sm:h-48 rounded-lg border-2 border-dark-primary-container/80 bg-dark-surface-container-lowest object-cover shadow-xl z-10"
                  />
                )}
              </>
            )}

            {/* Avatar fallback when no video */}
            {!showVideo && (
              <div className="flex flex-col items-center gap-gutter-lg text-center">
                <div className="relative">
                  <div
                    className={`w-40 h-40 sm:w-48 sm:h-48 rounded-full bg-dark-secondary-container flex items-center justify-center ring-4 transition-shadow ${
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
                      <span className="font-headline text-headline-lg text-dark-on-secondary-container">{otherInitials}</span>
                    )}
                  </div>
                  {localConnecting && (
                    <motion.div
                      animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
                      transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute -inset-2 rounded-full border-2 border-dark-primary-container/50"
                    />
                  )}
                </div>
                <div className="max-w-xs">
                  <h2 className="font-title text-title-lg text-dark-on-surface truncate">
                    {otherParticipant?.name ?? 'Unknown'}
                  </h2>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                    {!answered
                      ? 'Ringing…'
                      : localConnecting
                      ? 'Connecting...'
                      : mediaMode === 'jitsi'
                      ? 'Connected (Jitsi)'
                      : mediaMode === 'local'
                      ? 'Connected (P2P)'
                      : 'Connected'}
                  </span>
                </div>
              </div>
            )}

            {/* Top-left call type badge */}
            <div className="absolute top-3 left-3 inline-flex items-center gap-gutter-sm px-gutter-md py-1.5 rounded-full bg-dark-surface-container-lowest/90 border border-dark-secondary/40 clay-pill pointer-events-none">
              <Icon name={isVideoCall ? 'videocam' : 'headphones'} size={15} className="text-dark-secondary" />
              <span className="font-label text-label-md text-dark-on-surface">
                Direct {isVideoCall ? 'Video' : 'Voice'} Call
              </span>
            </div>
          </div>

          {/* Compact Control Dock */}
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

              {isVideoCall && (
                <button
                  type="button"
                  onClick={toggleCamera}
                  aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0"
                >
                  <Icon name={camOn ? 'videocam' : 'videocam_off'} size={18} className={camOn ? 'text-dark-primary' : 'text-dark-error'} />
                  <span className="font-label text-label-md">{camOn ? 'Camera' : 'Cam Off'}</span>
                </button>
              )}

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
                onClick={() => onNavigate('settings')}
                aria-label="Call settings"
                className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="tune" size={18} />
              </button>

              <button
                type="button"
                onClick={onEndCall}
                aria-label="End call"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              >
                <Icon name="call_end" size={18} />
                <span className="font-label text-label-md">End Call</span>
              </button>
            </motion.div>
          </div>
        </section>
      </MotionMain>

      {/* Right Drawer - Chat */}
      <AnimatePresence>
        {rightDrawer === 'chat' && (
          <motion.aside
            initial={{ x: 320 }}
            animate={{ x: 0 }}
            exit={{ x: 320 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="fixed inset-y-0 right-0 z-40 lg:relative lg:static lg:z-auto w-full lg:w-[320px] max-w-sm flex flex-col bg-dark-surface-container-low clay-panel border-l border-dark-outline-variant/50"
          >
            <div className="flex flex-col h-full">
              <div className="flex items-center justify-between p-gutter-md border-b border-dark-outline-variant/40">
                <h3 className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">Chat</h3>
                <button
                  type="button"
                  onClick={() => setRightDrawer('none')}
                  className="lg:hidden w-8 h-8 rounded-lg hover:bg-dark-surface-container text-dark-on-surface-variant flex items-center justify-center"
                >
                  <Icon name="close" size={18} />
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
                  <button type="submit" aria-label="Send message" className="w-8 h-8 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center shrink-0">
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
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Chat toggle button for mobile */}
      <AnimatePresence>
        {rightDrawer === 'none' && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => setRightDrawer('chat')}
            className="fixed bottom-gutter-lg right-gutter-lg lg:hidden z-50 w-12 h-12 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary shadow-xl flex items-center justify-center"
          >
            <Icon name="chat" size={22} />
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


