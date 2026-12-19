import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallParticipant, WebRTCRoomConfig } from '@/types';
import { useWebRTC } from '@/hooks/useWebRTC';

/**
 * Media UI for a native WebRTC call.
 *
 * The component owns no signaling itself: `useWebRTC` keeps one
 * RTCPeerConnection per remote participant (P2P mesh) and exchanges SDP/ICE
 * through Convex. This stage renders the local preview, remote tiles, the
 * active screen share and the connection state, and exposes mic/camera/share
 * actions through `actionsRef` so the call chrome can drive real media.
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
  stream: MediaStream | null;
  showVideo: boolean;
  muted?: boolean;
  screenSharing?: boolean;
  isSelf?: boolean;
}

/** One participant: muted video for the picture, separate audio element for sound. */
function MediaTile({
  name,
  initials,
  avatar,
  stream,
  showVideo,
  muted = false,
  screenSharing = false,
  isSelf = false,
}: MediaTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.srcObject = stream ?? null;
      if (stream) void video.play().catch(() => {});
    }
    const audio = audioRef.current;
    if (!audio) return;
    audio.srcObject = stream ?? null;
    if (!stream) return;
    let cancelled = false;
    const retry = () => {
      if (!cancelled) void audio.play().catch(() => {});
    };
    // Browsers can block unmuted autoplay until the next click or tap.
    void audio.play().catch(() => {
      window.addEventListener('pointerdown', retry, { once: true });
    });
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', retry);
    };
  }, [stream]);

  return (
    <article className="relative flex h-full min-h-[110px] items-center justify-center overflow-hidden rounded-xl bg-dark-surface-container clay-card">
      {showVideo && stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-gutter-xs p-gutter-sm text-center">
          {avatar ? (
            <img
              src={avatar}
              alt={name}
              className="h-14 w-14 rounded-full object-cover ring-2 ring-dark-secondary/50"
            />
          ) : (
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-dark-secondary-container font-headline text-headline-md text-dark-on-secondary-container clay-pill">
              {initials || '?'}
            </span>
          )}
          <span className="max-w-[10rem] truncate font-label text-label-sm text-dark-on-surface-variant">
            {name}
          </span>
        </div>
      )}

      {!isSelf && (
        <audio ref={audioRef} autoPlay className="hidden" aria-hidden="true" />
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-gutter-xs bg-dark-surface-container-lowest/80 px-gutter-sm py-1">
        <span className="truncate font-label text-label-sm text-dark-on-surface">
          {name}
          {isSelf ? ' (You)' : ''}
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
  const joinedNotifiedRef = useRef(false);

  const handleError = useCallback(
    (message: string) => {
      setLastError(message);
      onError?.(message);
    },
    [onError]
  );

  const rtc = useWebRTC({
    clientKey: config.callClientKey,
    self: caller,
    kind: config.kind,
    participants,
    active: Boolean(config.configured && config.callClientKey),
    iceServers: config.iceServers,
    startWithAudioMuted: config.startWithAudioMuted,
    startWithVideoMuted: config.kind !== 'video' || config.startWithVideoMuted,
    onError: handleError,
    onConnectionStateChange: (state) => {
      onConnectionChanged?.(state === 'connected');
      if (state === 'connected' && !joinedNotifiedRef.current) {
        joinedNotifiedRef.current = true;
        onJoined?.();
      }
      if (state === 'failed') onLeft?.();
    },
  });

  const { toggleAudio, toggleVideo, startScreenShare, stopScreenShare, trackState, localStream } =
    rtc;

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

  const localVideoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = localVideoRef.current;
    if (!video) return;
    video.srcObject = localStream;
    if (localStream) void video.play().catch(() => {});
  }, [localStream]);

  const selfId = rtc.selfId;
  const joined = participants.filter((person) => person.status === 'joined');
  const selfParticipant = joined.find((person) => person.id === selfId);
  const remoteParticipants = joined.filter((person) => person.id !== selfId);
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
      await rtc.stop();
      await rtc.start();
    } finally {
      setRetrying(false);
    }
  }, [rtc]);

  const connectionLabel =
    rtc.connectionState === 'connected'
      ? 'Connected · P2P mesh'
      : rtc.connectionState === 'failed'
        ? 'Connection failed'
        : rtc.connectionState === 'disconnected'
          ? 'Reconnecting…'
          : 'Connecting…';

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

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl bg-dark-surface-container-lowest">
      <div className="relative flex-1 overflow-hidden">
        {showingShare && shareStream ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black">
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
          </div>
        ) : (
          <div className="grid h-full auto-rows-fr grid-cols-1 gap-gutter-sm p-gutter-sm sm:grid-cols-2">
            <MediaTile
              name={selfParticipant?.name ?? caller.name}
              initials={initialsFor(selfParticipant?.name ?? caller.name, selfParticipant?.initials)}
              avatar={selfParticipant?.avatar}
              stream={localStream}
              showVideo={trackState.videoEnabled && Boolean(localStream)}
              muted={!trackState.audioEnabled}
              isSelf
            />
            {remoteParticipants.map((person) => (
              <MediaTile
                key={person.id}
                name={person.name}
                initials={initialsFor(person.name, person.initials)}
                avatar={person.avatar}
                stream={rtc.remoteStreams.get(person.id) ?? null}
                showVideo={Boolean(person.isCameraOn)}
                muted={Boolean(person.isMuted)}
                screenSharing={Boolean(person.isScreenSharing)}
              />
            ))}
          </div>
        )}

        {showingShare && (
          <div className="absolute inset-x-0 bottom-0 flex gap-gutter-sm overflow-x-auto bg-dark-surface-container-lowest/90 p-gutter-sm">
            <div className="h-20 w-28 shrink-0">
              <MediaTile
                name={selfParticipant?.name ?? caller.name}
                initials={initialsFor(selfParticipant?.name ?? caller.name, selfParticipant?.initials)}
                avatar={selfParticipant?.avatar}
                stream={localStream}
                showVideo={trackState.videoEnabled && Boolean(localStream)}
                muted={!trackState.audioEnabled}
                isSelf
              />
            </div>
            {remoteParticipants.map((person) => (
              <div key={person.id} className="h-20 w-28 shrink-0">
                <MediaTile
                  name={person.name}
                  initials={initialsFor(person.name, person.initials)}
                  avatar={person.avatar}
                  stream={rtc.remoteStreams.get(person.id) ?? null}
                  showVideo={Boolean(person.isCameraOn)}
                  muted={Boolean(person.isMuted)}
                />
              </div>
            ))}
          </div>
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
                {lastError ??
                  'Peers could not connect. Both people need a network path to each other (STUN works for most home networks).'}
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

        <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-dark-surface-container-lowest/90 px-gutter-sm py-1 clay-pill">
          <span
            className={`h-2 w-2 rounded-full ${
              rtc.connectionState === 'connected'
                ? 'bg-online'
                : rtc.connectionState === 'failed'
                  ? 'bg-dark-error'
                  : 'bg-amber-400'
            }`}
          />
          <span className="font-label text-label-sm text-dark-on-surface">{connectionLabel}</span>
        </div>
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
