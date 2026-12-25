import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallParticipant, WebRTCRoomConfig } from '@/types';
import { useCallEngine } from './CallEngineProvider';
import { classifyAudioPlayError, connectionFailureMessage, selectRemoteAudioEntries } from '@/utils/callMedia';
import { Icon } from '../Icon';
import { UserAvatar } from '../UserAvatar';

/**
 * Media UI for a native WebRTC call.
 *
 * Peer connections, local media, remote audio and the call timer are owned by
 * `CallEngineProvider` above the router. This stage is presentation only: it
 * renders the local preview, remote tiles, the active screen share and the
 * connection state, and exposes mic/camera/share actions through `actionsRef`
 * so the call chrome can drive the one global media session.
 */

export interface WebRTCStageActions {
  toggleAudio: () => Promise<boolean>;
  toggleVideo: () => Promise<boolean>;
  startScreenShare: () => Promise<boolean>;
  stopScreenShare: () => Promise<boolean>;
  isScreenSharing: () => boolean;
}

interface WebRTCStageProps {
  config: WebRTCRoomConfig;
  caller: { name: string; email?: string };
  participants?: CallParticipant[];
  actionsRef?: React.MutableRefObject<WebRTCStageActions | null>;
  /** Hide the internal "Connected · P2P mesh" pill (the party header shows it). */
  showConnectionPill?: boolean;
  /** Participant row ids currently speaking (active-speaker rings). */
  speakingPeerIds?: ReadonlySet<string>;
  /** True while the local user's microphone is picking up voice. */
  selfSpeaking?: boolean;
  /** Theater mode: the host view hides its sidebar so the stage expands. */
  theater?: boolean;
  /** Toggled from the screen-share overlay; collapses the side panel. */
  onToggleTheater?: () => void;
  onJoined?: () => void;
  onLeft?: () => void;
  onAudioChanged?: (muted: boolean) => void;
  onCameraChanged?: (enabled: boolean) => void;
  onScreenShareChanged?: (active: boolean) => void;
  onConnectionChanged?: (connected: boolean) => void;
  onError?: (message: string) => void;
}

function initialsFor(name: string, provided?: string) {
  if (provided) return provided;
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

interface MediaTileProps {
  name: string;
  initials: string;
  avatar?: string;
  /** Convex users id for live avatar-directory sync; falls back to `avatar`. */
  userId?: string;
  stream: MediaStream | null;
  showVideo: boolean;
  muted?: boolean;
  screenSharing?: boolean;
  isSelf?: boolean;
  /** Only the local camera feed is mirrored; remote video never is. */
  isLocal?: boolean;
  speaking?: boolean;
}

/** One participant: muted video for the picture; audio lives in CallAudioHost. */
function MediaTile({
  name,
  initials,
  avatar,
  userId,
  stream,
  showVideo,
  muted = false,
  screenSharing = false,
  isSelf = false,
  isLocal = false,
  speaking = false,
}: MediaTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!stream || !showVideo) {
      video.srcObject = null;
      return;
    }
    let cancelled = false;
    if (video.srcObject !== stream) video.srcObject = stream;
    const attemptPlay = () => {
      if (cancelled) return;
      video.play().catch((error) => {
        if (cancelled) return;
        const failure = classifyAudioPlayError(error);
        // AbortError means the element was unmounted or got a new source
        // while play() was pending; the next effect run starts playback.
        if (failure === 'aborted') return;
        // Tiles are display-only (muted video); remote audio lives in
        // CallAudioHost. Never swallow other failures silently.
        console.warn('[webrtc] video tile playback failed', failure);
      });
    };
    video.addEventListener('loadedmetadata', attemptPlay);
    attemptPlay();
    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', attemptPlay);
    };
  }, [showVideo, stream]);

  return (
    <article
      className={`relative flex h-full min-h-[110px] items-center justify-center overflow-hidden rounded-xl bg-dark-surface-container clay-card transition-shadow ${
        speaking ? 'ring-2 ring-[var(--accent-fill)]' : ''
      }`}
    >
      {showVideo && stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          // Mirror ONLY the local user's own camera preview. Remote streams
          // and screen shares must never be flipped.
          style={isLocal ? { transform: 'scaleX(-1)' } : undefined}
          className="h-full w-full object-cover"
        />
      ) : (
        // Camera off / inactive: centered circular profile picture with the
        // active-speaker pulse ring instead of a black box.
        <div className="relative flex flex-col items-center justify-center p-gutter-sm">
          <span className="relative block">
            <UserAvatar
              userId={userId}
              name={name}
              avatarUrl={avatar}
              initials={initials}
              className="w-20 h-20 rounded-full object-cover"
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-full ring-2 ${
                speaking ? 'ring-[var(--accent-fill)] animate-pulse' : 'ring-[var(--line-strong)]'
              }`}
            />
          </span>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-gutter-xs bg-dark-surface-container-lowest/80 px-gutter-sm py-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <UserAvatar
            userId={userId}
            name={name}
            avatarUrl={avatar}
            initials={initials}
            className="w-6 h-6 rounded-full object-cover shrink-0"
          />
          <span className="truncate font-label text-label-sm text-dark-on-surface">
            {name}
            {isSelf ? ' (You)' : ''}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {screenSharing && (
            <span className="font-label text-label-sm text-dark-secondary">sharing</span>
          )}
          {muted && <span className="font-label text-label-sm text-dark-error">muted</span>}
        </span>
      </div>
    </article>
  );
}

export function WebRTCStage({
  config,
  caller,
  participants = [],
  actionsRef,
  showConnectionPill = true,
  speakingPeerIds,
  selfSpeaking = false,
  theater = false,
  onToggleTheater,
  onJoined,
  onLeft,
  onAudioChanged,
  onCameraChanged,
  onScreenShareChanged,
  onConnectionChanged,
  onError,
}: WebRTCStageProps) {
  const [lastError, setLastError] = useState<string | null>(
    config.configured ? null : 'WebRTC is not configured for this call.'
  );
  const [retrying, setRetrying] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const joinedNotifiedRef = useRef(false);
  const failureNotifiedRef = useRef(false);
  const shareWrapRef = useRef<HTMLDivElement>(null);

  // Presentation-only view of the global engine. No RTCPeerConnection,
  // getUserMedia call or media track is owned by this component, so unmounting
  // the route can never stop the call.
  const rtc = useCallEngine();
  const { toggleAudio, toggleVideo, startScreenShare, stopScreenShare, trackState, localStream } =
    rtc;

  useEffect(() => {
    onConnectionChanged?.(rtc.connectionState === 'connected');
  }, [onConnectionChanged, rtc.connectionState]);

  useEffect(() => {
    if (rtc.connectionState !== 'connected' || joinedNotifiedRef.current) return;
    joinedNotifiedRef.current = true;
    onJoined?.();
  }, [onJoined, rtc.connectionState]);

  useEffect(() => {
    if (rtc.connectionState !== 'failed' || failureNotifiedRef.current) return;
    failureNotifiedRef.current = true;
    const message = 'Could not connect to the other participant.';
    setLastError(message);
    onError?.(message);
    onLeft?.();
  }, [onError, onLeft, rtc.connectionState]);

  const handleToggleAudio = useCallback(async () => {
    const enabled = await toggleAudio();
    if (enabled) setLastError(null);
    return enabled;
  }, [toggleAudio]);

  const handleToggleVideo = useCallback(async () => {
    const enabled = await toggleVideo();
    if (enabled) setLastError(null);
    return enabled;
  }, [toggleVideo]);

  const handleStartShare = useCallback(async () => {
    const ok = await startScreenShare();
    if (ok) setLastError(null);
    return ok;
  }, [startScreenShare]);

  const handleStopShare = useCallback(async () => stopScreenShare(), [stopScreenShare]);

  useEffect(() => {
    if (!actionsRef) return;
    actionsRef.current = {
      toggleAudio: handleToggleAudio,
      toggleVideo: handleToggleVideo,
      startScreenShare: handleStartShare,
      stopScreenShare: handleStopShare,
      isScreenSharing: () => trackState.screenSharing,
    };
    return () => {
      actionsRef.current = null;
    };
  }, [actionsRef, handleStartShare, handleStopShare, handleToggleAudio, handleToggleVideo, trackState.screenSharing]);

  // Report media changes exactly once per transition, including shares that end
  // through the browser's own "Stop sharing" control.
  const previousMediaRef = useRef<{
    audio: boolean | null;
    video: boolean | null;
    screen: boolean | null;
  }>({ audio: null, video: null, screen: null });

  useEffect(() => {
    const previous = previousMediaRef.current;
    if (previous.audio !== null && previous.audio !== trackState.audioEnabled) {
      onAudioChanged?.(!trackState.audioEnabled);
    }
    if (previous.video !== null && previous.video !== trackState.videoEnabled) {
      onCameraChanged?.(trackState.videoEnabled);
    }
    if (previous.screen !== null && previous.screen !== trackState.screenSharing) {
      onScreenShareChanged?.(trackState.screenSharing);
    }
    previousMediaRef.current = {
      audio: trackState.audioEnabled,
      video: trackState.videoEnabled,
      screen: trackState.screenSharing,
    };
  }, [
    onAudioChanged,
    onCameraChanged,
    onScreenShareChanged,
    trackState.audioEnabled,
    trackState.screenSharing,
    trackState.videoEnabled,
  ]);

  const selfId = rtc.selfId;
  const joined = participants.filter((person) => person.status === 'joined');
  const selfParticipant = joined.find((person) => person.id === selfId);
  const remoteParticipants = joined.filter((person) => person.id !== selfId);
  // Every received remote stream plays audio, independent of roster status.
  // The roster is used only for labels and tiles.
  const remoteAudioEntries = selectRemoteAudioEntries(
    rtc.remoteStreams,
    participants
  );
  const audioBlocked =
    remoteAudioEntries.some((entry) => rtc.blockedAudioPeers.has(entry.peerId)) ||
    rtc.blockedAudioPeers.size > 0;
  const sharingPeer = joined.find(
    (person) => person.isScreenSharing && person.id !== selfId
  );
  const remoteShareStream = sharingPeer
    ? rtc.remoteStreams.get(sharingPeer.id) ?? null
    : null;
  const localShareStream = trackState.screenSharing ? rtc.screenStream : null;
  const showingShare = Boolean(localShareStream || remoteShareStream);
  const shareStream = localShareStream ?? remoteShareStream;
  const shareLabel = localShareStream
    ? 'You are sharing your screen'
    : sharingPeer
      ? `${sharingPeer.name} is sharing their screen`
      : '';

  const handleRetry = useCallback(async () => {
    setRetrying(true);
    setLastError(null);
    try {
      await rtc.retryMedia();
    } finally {
      setRetrying(false);
    }
  }, [rtc.retryMedia]);

  const handleOpenPip = useCallback(async () => {
    const ok = await rtc.openPip();
    if (!ok) onError?.('Picture-in-Picture is not available in this browser.');
  }, [onError, rtc.openPip]);

  // Full-screen the screen-share spotlight (share stage + filmstrip).
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shareWrapRef.current?.requestFullscreen();
    } catch (error) {
      console.warn('[webrtc] fullscreen request failed', error);
    }
  }, []);

  const connectionLabel =
    rtc.connectionState === 'connected'
      ? 'Connected · P2P mesh'
      : rtc.connectionState === 'failed'
        ? 'Connection failed'
        : rtc.connectionState === 'disconnected'
          ? 'Reconnecting…'
          : 'Connecting…';
  const connectionDotClass =
    rtc.connectionState === 'connected'
      ? 'bg-online'
      : rtc.connectionState === 'failed'
        ? 'bg-dark-error'
        : 'bg-warning';

  if (!config.configured) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-gutter-xs rounded-xl bg-dark-surface-container-lowest p-gutter-lg text-center">
        <span className="font-label text-label-md text-dark-on-surface">Call media unavailable</span>
        <span className="max-w-sm font-body text-body-sm text-dark-on-surface-variant">
          {lastError ?? 'WebRTC is not configured for this call.'}
        </span>
      </div>
    );
  }

  // Tile descriptors shared by the grid and the screen-share filmstrip.
  const selfTileProps = {
    name: selfParticipant?.name ?? caller.name,
    initials: initialsFor(selfParticipant?.name ?? caller.name, selfParticipant?.initials),
    avatar: selfParticipant?.avatar,
    userId: selfParticipant?.userId,
    stream: localStream,
    showVideo: trackState.videoEnabled && Boolean(localStream),
    muted: !trackState.audioEnabled,
    isSelf: true,
    // Only the local camera feed is ever mirrored.
    isLocal: true,
    speaking: Boolean(selfSpeaking),
  };
  const renderRemoteTile = (person: CallParticipant, wrapperClass?: string) => {
    const tile = (
      <MediaTile
        name={person.name}
        initials={initialsFor(person.name, person.initials)}
        avatar={person.avatar}
        userId={person.userId}
        stream={rtc.remoteStreams.get(person.id) ?? null}
        showVideo={Boolean(person.isCameraOn)}
        muted={Boolean(person.isMuted)}
        screenSharing={Boolean(person.isScreenSharing)}
        speaking={speakingPeerIds?.has(person.id) ?? false}
      />
    );
    return wrapperClass ? (
      <div key={person.id} className={wrapperClass}>
        {tile}
      </div>
    ) : (
      tile
    );
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl bg-dark-surface-container-lowest">
      <div className="relative flex-1 overflow-hidden">
        {showingShare && shareStream ? (
          // Spotlight mode: the share owns a large 16:9 contain stage and all
          // camera/avatar tiles move into a compact filmstrip below it.
          <div ref={shareWrapRef} className="absolute inset-0 flex flex-col bg-black">
            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
              {/* object-contain only: a shared desktop/window is never cropped. */}
              <VideoSurface stream={shareStream} className="h-full w-full object-contain" />
              <div className="absolute left-3 top-3 flex items-center gap-gutter-xs rounded-full bg-dark-surface-container-lowest/90 px-gutter-md py-1.5 clay-pill">
                <span className="font-label text-label-sm text-dark-on-surface">{shareLabel}</span>
                {localShareStream && (
                  <button
                    type="button"
                    onClick={() => void handleStopShare()}
                    className="rounded-full bg-dark-error-container px-gutter-sm py-0.5 font-label text-label-sm text-dark-on-error-container"
                  >
                    Stop
                  </button>
                )}
              </div>
              <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-dark-surface-container-lowest/90 px-gutter-sm py-1 clay-pill">
                {onToggleTheater && (
                  <button
                    type="button"
                    onClick={onToggleTheater}
                    title={theater ? 'Show sidebar' : 'Hide sidebar (theater mode)'}
                    aria-label={theater ? 'Show sidebar' : 'Hide sidebar (theater mode)'}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-dark-on-surface-variant transition-colors hover:bg-dark-surface-container-high hover:text-dark-primary"
                  >
                    <Icon name={theater ? 'panel_right_open' : 'panel_right_close'} size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleToggleFullscreen()}
                  title={fullscreen ? 'Exit full-screen' : 'Full-screen'}
                  aria-label={fullscreen ? 'Exit full-screen' : 'Full-screen'}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-dark-on-surface-variant transition-colors hover:bg-dark-surface-container-high hover:text-dark-primary"
                >
                  <Icon name={fullscreen ? 'fullscreen_exit' : 'fullscreen'} size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenPip()}
                  disabled={rtc.pipOpen}
                  title="Picture-in-Picture"
                  aria-label="Open picture-in-picture"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-dark-on-surface-variant transition-colors hover:bg-dark-surface-container-high hover:text-dark-primary disabled:opacity-50"
                >
                  <Icon name="picture_in_picture_alt" size={14} />
                </button>
              </div>
            </div>
            <div className="flex h-32 shrink-0 items-stretch gap-gutter-sm overflow-x-auto border-t border-dark-outline-variant/30 bg-dark-surface-container-lowest/95 p-gutter-sm">
              <div className="h-full aspect-video shrink-0">
                <MediaTile {...selfTileProps} />
              </div>
              {remoteParticipants.map((person) =>
                renderRemoteTile(person, 'h-full aspect-video shrink-0')
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Responsive auto-fit grid: 2-6+ participants scale cleanly. */}
            <div
              className="grid h-full gap-gutter-sm overflow-y-auto p-gutter-sm"
              style={{
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gridAutoRows: 'minmax(180px, 1fr)',
              }}
            >
              <MediaTile key="self" {...selfTileProps} />
              {remoteParticipants.map((person) => renderRemoteTile(person))}
            </div>
            <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-dark-surface-container-lowest/90 px-gutter-sm py-1 clay-pill">
              <button
                type="button"
                onClick={() => void handleOpenPip()}
                disabled={rtc.pipOpen}
                title="Picture-in-Picture"
                aria-label="Open picture-in-picture"
                className="flex h-6 w-6 items-center justify-center rounded-full text-dark-on-surface-variant transition-colors hover:bg-dark-surface-container-high hover:text-dark-primary disabled:opacity-50"
              >
                <Icon name="picture_in_picture_alt" size={14} />
              </button>
              {showConnectionPill && (
                <>
                  <span className={`h-2 w-2 rounded-full ${connectionDotClass}`} />
                  <span className="font-label text-label-sm text-dark-on-surface">
                    {connectionLabel}
                  </span>
                </>
              )}
            </div>
          </>
        )}

        {!rtc.isMediaReady && rtc.connectionState !== 'failed' && (
          <div className="absolute inset-0 flex items-center justify-center bg-dark-surface-container-lowest/80">
            <div className="flex flex-col items-center gap-gutter-xs text-center">
              <span className="block h-10 w-10 animate-spin rounded-full border-b-2 border-dark-primary" />
              <span className="font-title text-title-md text-dark-on-surface">
                {retrying ? 'Reconnecting…' : 'Starting media…'}
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Allow camera and microphone access to join.
              </span>
            </div>
          </div>
        )}

        {rtc.connectionState === 'failed' && (
          <div className="absolute inset-0 flex items-center justify-center bg-dark-surface-container-lowest/90">
            <div className="flex max-w-sm flex-col items-center gap-gutter-sm p-gutter-lg text-center">
              <span className="font-title text-title-md text-dark-on-surface">Connection failed</span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                {connectionFailureMessage(lastError)}
              </span>
              <button
                type="button"
                onClick={() => void handleRetry()}
                disabled={retrying}
                className="rounded-xl bg-dark-primary-container px-gutter-lg py-gutter-sm font-label text-label-md text-dark-on-primary-container clay-btn-primary disabled:opacity-60"
              >
                {retrying ? 'Retrying…' : 'Retry connection'}
              </button>
            </div>
          </div>
        )}

        {audioBlocked && rtc.connectionState !== 'failed' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-gutter-sm">
            <button
              type="button"
              onClick={rtc.unlockAudio}
              className="pointer-events-auto inline-flex items-center gap-gutter-xs rounded-full bg-dark-primary-container px-gutter-lg py-2 font-label text-label-md text-dark-on-primary-container clay-btn-primary"
            >
              <Icon name="volume_up" size={18} />
              Tap to enable call audio
            </button>
          </div>
        )}

      </div>

      {lastError && rtc.connectionState !== 'failed' && (
        <p className="border-t border-dark-outline-variant/40 px-gutter-sm py-1 font-body text-body-sm text-dark-error">
          {lastError}
        </p>
      )}
    </div>
  );
}

function VideoSurface({ stream, className }: { stream: MediaStream; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    void video.play().catch(() => {});
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted className={className} />;
}
