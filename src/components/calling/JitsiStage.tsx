import React, { useEffect, useRef, useState } from 'react';
import type { JitsiRoomConfig } from '../../types';
import type { JitsiCaller } from '../../lib/calling/jitsi';
import { createJitsiMeeting, type JitsiMeetingApi } from '../../lib/calling/jitsi';
import { Icon } from '../Icon';

interface JitsiStageProps {
  config: JitsiRoomConfig;
  caller: JitsiCaller;
  apiRef: React.MutableRefObject<JitsiMeetingApi | null>;
  onJoined?: () => void;
  onLeft?: () => void;
  onAudioChanged?: (muted: boolean) => void;
  onCameraChanged?: (enabled: boolean) => void;
  onScreenShareChanged?: (sharing: boolean) => void;
  onConnectionChanged?: (connected: boolean) => void;
  onParticipantCount?: (count: number) => void;
  onError?: (message: string) => void;
}

/** Mounts the real self-hosted Jitsi meeting into the existing call stage. */
export const JitsiStage: React.FC<JitsiStageProps> = ({
  config,
  caller,
  apiRef,
  onJoined,
  onLeft,
  onAudioChanged,
  onCameraChanged,
  onScreenShareChanged,
  onConnectionChanged,
  onParticipantCount,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({
    onJoined,
    onLeft,
    onAudioChanged,
    onCameraChanged,
    onScreenShareChanged,
    onConnectionChanged,
    onParticipantCount,
    onError,
  });
  const [failure, setFailure] = useState<string | null>(null);

  callbacksRef.current = {
    onJoined,
    onLeft,
    onAudioChanged,
    onCameraChanged,
    onScreenShareChanged,
    onConnectionChanged,
    onParticipantCount,
    onError,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let meeting: JitsiMeetingApi | null = null;
    setFailure(null);

    createJitsiMeeting({ container, config, caller })
      .then((api) => {
        if (cancelled) {
          api.dispose();
          return;
        }
        meeting = api;
        apiRef.current = api;

        api.on('videoConferenceJoined', () => {
          callbacksRef.current.onJoined?.();
          callbacksRef.current.onConnectionChanged?.(true);
        });
        api.on('videoConferenceLeft', () => {
          callbacksRef.current.onLeft?.();
          callbacksRef.current.onConnectionChanged?.(false);
        });
        api.on('readyToClose', () => callbacksRef.current.onLeft?.());
        api.on('audioMuteStatusChanged', (payload) => {
          const muted = Boolean((payload as { muted?: boolean })?.muted);
          callbacksRef.current.onAudioChanged?.(muted);
        });
        api.on('videoMuteStatusChanged', (payload) => {
          const muted = Boolean((payload as { muted?: boolean })?.muted);
          callbacksRef.current.onCameraChanged?.(!muted);
        });
        api.on('screenSharingStatusChanged', (payload) => {
          const data = payload as { on?: boolean } | undefined;
          callbacksRef.current.onScreenShareChanged?.(Boolean(data?.on));
        });
        api.on('errorOccurred', (payload) => {
          const error = payload as {
            type?: string;
            message?: string;
            name?: string;
            isFatal?: boolean;
          };
          const message = error.message || error.name || 'Jitsi Meet reported an error.';
          if (error.type === 'CONNECTION') {
            callbacksRef.current.onConnectionChanged?.(false);
          }
          if (error.isFatal) {
            setFailure(message);
          }
          callbacksRef.current.onError?.(message);
        });
        api.on('participantJoined', () => {
          const count = api.getParticipantCount();
          if (count !== null) callbacksRef.current.onParticipantCount?.(count);
        });
        api.on('participantLeft', () => {
          const count = api.getParticipantCount();
          if (count !== null) callbacksRef.current.onParticipantCount?.(count);
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : 'Could not start the call.';
        setFailure(message);
        callbacksRef.current.onError?.(message);
      });

    return () => {
      cancelled = true;
      meeting?.dispose();
      if (apiRef.current === meeting) apiRef.current = null;
    };
    // The JWT is short-lived. Jitsi's IFrame API has no documented in-place
    // token update, so a refreshed token intentionally remounts the meeting.
    // It rejoins the same Jitsi room and keeps the Convex call metadata intact.
  }, [
    apiRef,
    caller.email,
    caller.name,
    config.domain,
    config.roomName,
    config.startWithAudioMuted,
    config.startWithVideoMuted,
    config.title,
    config.token,
  ]);

  return (
    <div className="relative h-full min-h-[240px] w-full overflow-hidden rounded-xl bg-dark-surface-container-lowest">
      <div ref={containerRef} className="absolute inset-0" />
      {failure && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-gutter-sm p-gutter-lg text-center bg-dark-surface-container-lowest/95">
          <Icon name="wifi_off" size={28} className="text-dark-error" />
          <span className="font-label text-label-md text-dark-on-surface">
            Call media is unavailable
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant max-w-sm">
            {failure}
          </span>
        </div>
      )}
    </div>
  );
};
