import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallParticipant, WebRTCRoomConfig } from '@/types';
import { useWebRTC } from '@/hooks/useWebRTC';
import {
  AUDIO_PLAY_TIMEOUT_MS,
  classifyAudioPlayError,
  connectionFailureMessage,
  primeCallAudio,
  releaseCallAudioContext,
  selectRemoteAudioEntries,
  shouldShowAudioUnlock,
  shouldShowAudioUnlockAfterTimeout,
} from '@/utils/callMedia';
import { Icon } from '../Icon';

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

/**
 * Plays one remote participant's audio for the lifetime of the call stage.
 * Kept outside the layout branches so switching grid/share never remounts the
 * element or drops playback. Uses a dedicated hidden <audio> element and one
 * stable MediaStream per peer: tracks added later arrive through the stream's
 * `addtrack` event without swapping `srcObject`. When autoplay is blocked it
 * stays retrying on any tap/key press and reports the blocked state so the
 * stage can show an explicit "Tap to enable call audio" control. Playback
 * failures are logged with their reason instead of masked.
 */
function RemoteAudio({
  peerId,
  peerName,
  stream,
  unlockTick,
  onBlockedChange,
}: {
  peerId: string;
  peerName: string;
  stream: MediaStream | null;
  unlockTick: number;
  onBlockedChange: (peerId: string, blocked: boolean) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const blockedRef = useRef(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    let cancelled = false;
    let pauseRetry: number | null = null;
    let playTimeout: number | null = null;
    let firedPlaying = false;

    const publishBlocked = (blocked: boolean) => {
      if (cancelled || blockedRef.current === blocked) return;
      blockedRef.current = blocked;
      onBlockedChange(peerId, blocked);
    };

    const hasLiveAudio = () =>
      Boolean(stream?.getAudioTracks().some((track) => track.readyState === 'live'));

    const clearPlayTimeout = () => {
      if (playTimeout !== null) {
        window.clearTimeout(playTimeout);
        playTimeout = null;
      }
    };

    // Show the unlock control if a live audio track exists and no `playing`
    // event fired within three seconds, even when play() resolved.
    const armPlayTimeout = () => {
      if (cancelled || firedPlaying || playTimeout !== null) return;
      if (!hasLiveAudio()) return;
      const startedAt = Date.now();
      playTimeout = window.setTimeout(() => {
        playTimeout = null;
        if (cancelled || firedPlaying || !hasLiveAudio()) return;
        const elapsed = Date.now() - startedAt;
        if (
          shouldShowAudioUnlockAfterTimeout({
            hasLiveAudio: true,
            hasFiredPlaying: firedPlaying,
            elapsedMs: elapsed,
          })
        ) {
          console.warn(
            '[webrtc] remote audio for',
            peerName,
            'has not fired playing after',
            elapsed,
            'ms; showing unlock control'
          );
          publishBlocked(true);
        }
      }, AUDIO_PLAY_TIMEOUT_MS);
    };

    const attemptPlay = () => {
      if (cancelled || !audio || !stream) return;
      if (!hasLiveAudio()) {
        publishBlocked(false);
        return;
      }
      if (audio.srcObject !== stream) {
        audio.muted = false;
        audio.volume = 1;
        audio.srcObject = stream;
      }
      armPlayTimeout();
      if (!audio.paused && !audio.ended && audio.readyState >= 2) {
        publishBlocked(false);
        return;
      }
      try {
        const result = audio.play();
        if (result && typeof result.then === 'function') {
          result.then(
            () => {
              if (cancelled) return;
              console.log('[webrtc] remote audio play() resolved for', peerName, {
                peerId,
                paused: audio.paused,
                readyState: audio.readyState,
                hasLiveAudio: hasLiveAudio(),
              });
              // A resolved play() promise is not proof of playback: wait for
              // the playing event, with the three-second timeout as fallback.
              if (!firedPlaying) armPlayTimeout();
            },
            (error: unknown) => {
              if (cancelled) return;
              const failure = classifyAudioPlayError(error);
              console.warn('[webrtc] remote audio play failed for', peerName, failure, error);
              if (shouldShowAudioUnlock(failure)) publishBlocked(true);
            }
          );
        }
      } catch (error) {
        const failure = classifyAudioPlayError(error);
        console.warn('[webrtc] remote audio play threw for', peerName, failure, error);
        if (shouldShowAudioUnlock(failure)) publishBlocked(true);
      }
    };

    if (!stream) {
      audio.pause();
      audio.srcObject = null;
      publishBlocked(false);
      return () => {
        cancelled = true;
      };
    }

    audio.muted = false;
    audio.volume = 1;
    audio.srcObject = stream;

    const onGesture = () => attemptPlay();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') attemptPlay();
    };
    const onPlaying = () => {
      firedPlaying = true;
      clearPlayTimeout();
      console.log('[webrtc] remote audio playing for', peerName, peerId, {
        muted: audio.muted,
        volume: audio.volume,
        paused: audio.paused,
        readyState: audio.readyState,
        audioTracks: stream.getAudioTracks().map((track) => ({
          enabled: track.enabled,
          muted: track.muted,
          readyState: track.readyState,
        })),
      });
      publishBlocked(false);
    };
    const onPause = () => {
      // Never let the element sit paused while a live audio track exists.
      if (!hasLiveAudio()) return;
      if (pauseRetry !== null) window.clearTimeout(pauseRetry);
      pauseRetry = window.setTimeout(() => {
        pauseRetry = null;
        if (!cancelled) attemptPlay();
      }, 250);
    };
    const onError = () => {
      const mediaError = audio.error;
      console.warn('[webrtc] remote audio element error for', peerName, peerId, {
        code: mediaError?.code ?? null,
        message: mediaError?.message ?? null,
      });
      attemptPlay();
    };

    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    window.addEventListener('click', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
    window.addEventListener('focus', onGesture);
    document.addEventListener('visibilitychange', onVisibility);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('canplay', onGesture);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    // Tracks can arrive after the stream was first attached (audio then video);
    // start playback as soon as a live audio track exists.
    const onTrackChange = () => {
      if (!hasLiveAudio()) {
        clearPlayTimeout();
        publishBlocked(false);
        return;
      }
      attemptPlay();
    };
    stream.addEventListener('addtrack', onTrackChange);
    stream.addEventListener('removetrack', onTrackChange);

    attemptPlay();

    return () => {
      cancelled = true;
      clearPlayTimeout();
      if (pauseRetry !== null) window.clearTimeout(pauseRetry);
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('touchstart', onGesture, true);
      window.removeEventListener('click', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      window.removeEventListener('focus', onGesture);
      document.removeEventListener('visibilitychange', onVisibility);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('canplay', onGesture);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      stream.removeEventListener('addtrack', onTrackChange);
      stream.removeEventListener('removetrack', onTrackChange);
      if (blockedRef.current) {
        blockedRef.current = false;
        onBlockedChange(peerId, false);
      }
    };
  }, [onBlockedChange, peerId, peerName, stream, unlockTick]);

  return (
    <audio
      ref={audioRef}
      autoPlay
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      className="pointer-events-none fixed h-px w-px overflow-hidden opacity-0"
    />
  );
}

/** One participant: muted video for the picture; audio lives in RemoteAudio. */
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
        // RemoteAudio. Never swallow other failures silently.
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
  const [audioUnlockTick, setAudioUnlockTick] = useState(0);
  const [blockedAudioPeers, setBlockedAudioPeers] = useState<Set<string>>(new Set());
  const joinedNotifiedRef = useRef(false);

  // Release the shared AudioContext used for audio priming when the stage
  // unmounts (call ended or left). Priming in App.tsx stays unchanged.
  useEffect(() => {
    return () => {
      releaseCallAudioContext();
    };
  }, []);

  const handleAudioBlocked = useCallback((peerId: string, blocked: boolean) => {
    setBlockedAudioPeers((prev) => {
      if (prev.has(peerId) === blocked) return prev;
      const next = new Set(prev);
      if (blocked) next.add(peerId);
      else next.delete(peerId);
      return next;
    });
  }, []);

  const handleEnableAudio = useCallback(() => {
    primeCallAudio();
    setAudioUnlockTick((tick) => tick + 1);
  }, []);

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
    selfId: config.selfParticipantId ?? null,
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
    remoteAudioEntries.some((entry) => blockedAudioPeers.has(entry.peerId)) ||
    Array.from(blockedAudioPeers).length > 0;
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
      {remoteAudioEntries.map((entry) => (
        <RemoteAudio
          key={entry.peerId}
          peerId={entry.peerId}
          peerName={entry.name}
          stream={entry.stream}
          unlockTick={audioUnlockTick}
          onBlockedChange={handleAudioBlocked}
        />
      ))}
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
              onClick={handleEnableAudio}
              className="pointer-events-auto inline-flex items-center gap-gutter-xs rounded-full bg-dark-primary-container px-gutter-lg py-2 font-label text-label-md text-dark-on-primary-container clay-btn-primary"
            >
              <Icon name="volume_up" size={18} />
              Tap to enable call audio
            </button>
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
