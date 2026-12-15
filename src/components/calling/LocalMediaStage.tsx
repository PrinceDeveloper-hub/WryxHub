import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { SafeImage } from '@/components/SafeImage';

interface LocalMediaStageProps {
  /** Show the camera stream when the browser grants it. */
  wantCamera: boolean;
  /** Ask for the microphone too. */
  wantMic: boolean;
  name: string;
  avatar?: string;
  initials?: string;
  className?: string;
  onStatus?: (status: 'off' | 'live' | 'denied') => void;
}

/**
 * Browser-local media preview. It is the fallback when the Convex call room is
 * still loading or the deployment is offline: the call opens, the camera and
 * mic are requested from the browser, and a missing device or permission shows
 * a quiet notice instead of a blocking "not configured" error. Live calls use
 * WebRTCStage.
 */
export function LocalMediaStage({
  wantCamera,
  wantMic,
  name,
  avatar,
  initials,
  className = '',
  onStatus,
}: LocalMediaStageProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<'off' | 'live' | 'denied'>('off');

  useEffect(() => {
    let cancelled = false;

    const stop = () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };

    stop();

    if (!wantCamera && !wantMic) {
      setStatus('off');
      onStatus?.('off');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('denied');
      onStatus?.('denied');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: wantCamera, audio: wantMic })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        // Play the camera only. The mic is captured for the call but must not
        // loop back through the speakers.
        stream.getAudioTracks().forEach((track) => {
          track.enabled = wantMic;
        });
        if (videoRef.current && wantCamera) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
        setStatus('live');
        onStatus?.('live');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('denied');
        onStatus?.('denied');
      });

    return () => {
      cancelled = true;
      stop();
    };
    // onStatus is intentionally not a dependency: parents pass inline closures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantCamera, wantMic]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-dark-surface-container-lowest clay-card ${className}`}
    >
      {wantCamera && status === 'live' ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label={`${name} camera preview`}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center gap-gutter-sm p-gutter-lg text-center">
          {avatar ? (
            <SafeImage
              src={avatar}
              alt={name}
              fallbackText={initials ?? '?'}
              className="w-24 h-24 rounded-full object-cover"
            />
          ) : (
            <span className="w-24 h-24 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center font-headline text-headline-md">
              {initials ?? name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="font-label text-label-md text-dark-on-surface">{name}</span>
          <span className="inline-flex items-center gap-gutter-xs font-body text-body-sm text-dark-on-surface-variant">
            <Icon name={status === 'denied' ? 'videocam_off' : 'info'} size={15} />
            {status === 'denied'
              ? 'Camera or microphone is blocked. The call stays open.'
              : 'Camera is off. Turn it on from the call dock.'}
          </span>
        </div>
      )}
    </div>
  );
}
