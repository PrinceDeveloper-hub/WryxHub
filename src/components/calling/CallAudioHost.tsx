import { useEffect, useRef } from 'react';
import {
  AUDIO_PLAY_TIMEOUT_MS,
  classifyAudioPlayError,
  selectRemoteAudioEntries,
  shouldShowAudioUnlock,
  shouldShowAudioUnlockAfterTimeout,
} from '@/utils/callMedia';
import type { CallSessionParticipant } from '@/utils/callSession';

/**
 * Persistent remote audio playback. This lives in the global call engine, not
 * in a route-level call view: navigating away from /call must never stop
 * hearing the other participant. It is also the ONLY place that plays remote
 * audio — PiP video elements are muted — so opening a floating window cannot
 * create duplicate playback.
 */
function RemoteAudio({
  peerId,
  peerName,
  stream,
  unlockTick,
  onBlockedChange,
  deafened = false,
}: {
  peerId: string;
  peerName: string;
  stream: MediaStream | null;
  unlockTick: number;
  onBlockedChange: (peerId: string, blocked: boolean) => void;
  /** Deafen: playback stays attached but the element is silenced. */
  deafened?: boolean;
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
    const armPlayTimeout = () => {
      if (cancelled || firedPlaying || playTimeout !== null || !hasLiveAudio()) return;
      const startedAt = Date.now();
      playTimeout = window.setTimeout(() => {
        playTimeout = null;
        if (cancelled || firedPlaying || !hasLiveAudio()) return;
        if (
          shouldShowAudioUnlockAfterTimeout({
            hasLiveAudio: true,
            hasFiredPlaying: false,
            elapsedMs: Date.now() - startedAt,
          })
        ) {
          console.warn('[call-audio] no playing event for', peerName, 'after', AUDIO_PLAY_TIMEOUT_MS, 'ms');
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
      audio.muted = deafened;
      if (audio.srcObject !== stream) {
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
              if (!cancelled && !firedPlaying) armPlayTimeout();
            },
            (error: unknown) => {
              if (cancelled) return;
              const failure = classifyAudioPlayError(error);
              console.warn('[call-audio] play failed for', peerName, failure, error);
              if (shouldShowAudioUnlock(failure)) publishBlocked(true);
            }
          );
        }
      } catch (error) {
        const failure = classifyAudioPlayError(error);
        console.warn('[call-audio] play threw for', peerName, failure, error);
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
    audio.muted = deafened;
    audio.volume = 1;
    audio.srcObject = stream;

    const onGesture = () => attemptPlay();
    const onVisibility = () => {
      // Visibility changes only retry playback; they never end the call.
      if (document.visibilityState === 'visible') attemptPlay();
    };
    const onPlaying = () => {
      firedPlaying = true;
      clearPlayTimeout();
      console.log('[call-audio] playing for', peerName, peerId, {
        muted: audio.muted,
        paused: audio.paused,
        readyState: audio.readyState,
      });
      publishBlocked(false);
    };
    const onPause = () => {
      if (!hasLiveAudio()) return;
      if (pauseRetry !== null) window.clearTimeout(pauseRetry);
      pauseRetry = window.setTimeout(() => {
        pauseRetry = null;
        if (!cancelled) attemptPlay();
      }, 250);
    };
    const onError = () => {
      console.warn('[call-audio] element error for', peerName, audio.error?.code ?? null);
      attemptPlay();
    };
    const onTrackChange = () => {
      if (!hasLiveAudio()) {
        clearPlayTimeout();
        publishBlocked(false);
        return;
      }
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
  }, [deafened, onBlockedChange, peerId, peerName, stream, unlockTick]);

  // Deafen toggles only silence/unmute the element; playback state is kept.
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.muted = deafened;
  }, [deafened]);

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

export function CallAudioHost({
  streams,
  participants,
  unlockTick,
  onBlockedChange,
  muted = false,
}: {
  streams: ReadonlyMap<string, MediaStream>;
  participants: CallSessionParticipant[];
  unlockTick: number;
  onBlockedChange: (peerId: string, blocked: boolean) => void;
  /** Deafen switch owned by the call engine (party overlay control). */
  muted?: boolean;
}) {
  const entries = selectRemoteAudioEntries(streams, participants);
  return (
    <>
      {entries.map((entry) => (
        <RemoteAudio
          key={entry.peerId}
          peerId={entry.peerId}
          peerName={entry.name}
          stream={entry.stream}
          unlockTick={unlockTick}
          onBlockedChange={onBlockedChange}
          deafened={muted}
        />
      ))}
    </>
  );
}
