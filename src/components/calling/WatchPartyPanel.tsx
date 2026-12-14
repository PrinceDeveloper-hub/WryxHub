import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { WatchPartyState } from '../../types';
import { Icon } from '../Icon';

interface WatchPartyPanelProps {
  enabled: boolean;
  canControl: boolean;
  party?: WatchPartyState | null;
  onStart: (sourceUrl: string, sourceTitle: string) => Promise<boolean>;
  onControl: (
    patch: {
      isPlaying?: boolean;
      positionSeconds?: number;
      playbackRate?: number;
    },
  ) => Promise<boolean>;
  onEnd: () => Promise<boolean>;
  onToast: (message: string) => void;
}

type YouTubePlayer = {
  destroy?: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setPlaybackRate: (rate: number) => void;
};

type YouTubeNamespace = {
  Player: new (
    element: HTMLElement,
    options: Record<string, unknown>,
  ) => YouTubePlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number; BUFFERING: number; CUED: number };
};

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubePromise: Promise<void> | null = null;

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve();
  if (youtubePromise) return youtubePromise;
  youtubePromise = new Promise<void>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      youtubePromise = null;
      reject(new Error('Could not load the YouTube player.'));
    };
    document.head.appendChild(script);
  });
  return youtubePromise;
}

function idFromEmbed(url: string, kind: WatchPartyState['sourceKind']) {
  if (kind === 'youtube') return url.match(/\/embed\/([a-zA-Z0-9_-]{6,20})/)?.[1] ?? '';
  if (kind === 'vimeo') return url.match(/\/video\/(\d+)/)?.[1] ?? '';
  return '';
}

/** Host-controlled Watch Party; playback state is synced through Convex. */
export const WatchPartyPanel: React.FC<WatchPartyPanelProps> = ({
  enabled,
  canControl,
  party,
  onStart,
  onControl,
  onEnd,
  onToast,
}) => {
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [duration, setDuration] = useState(0);
  const [localTime, setLocalTime] = useState(0);

  const partyRef = useRef(party);
  const toastRef = useRef(onToast);
  const youtubeMountRef = useRef<HTMLDivElement>(null);
  const youtubePlayerRef = useRef<YouTubePlayer | null>(null);
  const vimeoFrameRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const applyRef = useRef<() => void>(() => {});

  partyRef.current = party;
  toastRef.current = onToast;

  const mediaId = useMemo(
    () => (party ? idFromEmbed(party.embedUrl, party.sourceKind) : ''),
    [party],
  );

  const vimeoSrc = useMemo(() => {
    if (!party || party.sourceKind !== 'vimeo') return '';
    try {
      const url = new URL(party.embedUrl);
      url.searchParams.set('origin', window.location.origin);
      return url.toString();
    } catch {
      return party.embedUrl;
    }
  }, [party]);

  const postVimeo = (method: string, value?: unknown) => {
    const target = vimeoFrameRef.current?.contentWindow;
    if (!target) return;
    target.postMessage(JSON.stringify({ method, value }), 'https://player.vimeo.com');
  };

  applyRef.current = () => {
    const current = partyRef.current;
    if (!current || current.status === 'ended') return;
    const control = current.canControl;

    if (current.sourceKind === 'video') {
      const video = videoRef.current;
      if (!video) return;
      if (Math.abs(video.currentTime - current.positionSeconds) > 2) {
        try {
          video.currentTime = current.positionSeconds;
        } catch {
          // Metadata may not be ready yet; the next sync tick will retry.
        }
      }
      video.playbackRate = current.playbackRate;
      if (current.isPlaying) {
        void video.play().catch(() => toastRef.current('Tap play to enable sync playback.'));
      } else {
        video.pause();
      }
      setDuration(video.duration || 0);
      return;
    }

    if (current.sourceKind === 'youtube') {
      const player = youtubePlayerRef.current;
      if (!player) return;
      if (Math.abs(player.getCurrentTime() - current.positionSeconds) > 2) {
        player.seekTo(current.positionSeconds, control);
      }
      player.setPlaybackRate(current.playbackRate);
      if (current.isPlaying) player.playVideo();
      else player.pauseVideo();
      setDuration(player.getDuration() || 0);
      return;
    }

    const target = vimeoFrameRef.current?.contentWindow;
    if (!target) return;
    if (Math.abs(localTime - current.positionSeconds) > 2) {
      postVimeo('seek', current.positionSeconds);
    }
    postVimeo('setRate', current.playbackRate);
    postVimeo(current.isPlaying ? 'play' : 'pause');
  };

  useEffect(() => {
    applyRef.current();
  }, [party?.updatedAt, party?.isPlaying, party?.positionSeconds, party?.playbackRate]);

  useEffect(() => {
    if (!party || party.sourceKind !== 'youtube' || !mediaId) return;
    let cancelled = false;
    loadYouTubeApi()
      .then(() => {
        if (cancelled || !youtubeMountRef.current || !window.YT) return;
        youtubePlayerRef.current?.destroy?.();
        const player = new window.YT.Player(youtubeMountRef.current, {
          videoId: mediaId,
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            controls: partyRef.current?.canControl ? 1 : 0,
          },
          events: {
            onReady: () => {
              setDuration(player.getDuration() || 0);
              applyRef.current();
            },
            onStateChange: (event: { data?: number }) => {
              const yt = window.YT;
              if (!yt) return;
              if (event.data === yt.PlayerState.PLAYING || event.data === yt.PlayerState.CUED) {
                setDuration(player.getDuration() || 0);
              }
            },
          },
        });
        youtubePlayerRef.current = player;
        applyRef.current();
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          toastRef.current(error instanceof Error ? error.message : 'Could not load the video.');
        }
      });

    return () => {
      cancelled = true;
      youtubePlayerRef.current?.destroy?.();
      youtubePlayerRef.current = null;
    };
  }, [mediaId, party?.sourceKind]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const player = youtubePlayerRef.current;
      if (player && typeof player.getCurrentTime === 'function') {
        setLocalTime(player.getCurrentTime() || 0);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!party || party.sourceKind !== 'vimeo') return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://player.vimeo.com') return;
      try {
        const data =
          typeof event.data === 'string'
            ? (JSON.parse(event.data) as { event?: string; data?: unknown })
            : (event.data as { event?: string; data?: unknown });
        if (data.event === 'timeupdate' && typeof data.data === 'number') setLocalTime(data.data);
        if (data.event === 'durationchange' && typeof data.data === 'number') {
          setDuration(data.data);
        }
      } catch {
        // Ignore unrelated postMessage traffic.
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [party?.sourceKind]);

  const handleStart = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sourceUrl.trim()) return;
    setBusy(true);
    const ok = await onStart(sourceUrl.trim(), sourceTitle.trim() || 'Watch Party');
    setBusy(false);
    if (ok) {
      setSourceUrl('');
      setSourceTitle('');
      toastRef.current('Watch Party is live for everyone in the call.');
    } else {
      toastRef.current('Could not start Watch Party. Use a public embeddable video URL.');
    }
  };

  const handleControl = async (patch: {
    isPlaying?: boolean;
    positionSeconds?: number;
    playbackRate?: number;
  }) => {
    const ok = await onControl(patch);
    if (!ok) toastRef.current('Only the call host can control Watch Party.');
  };

  const maxTime = Math.max(Math.floor(duration || 0), 1);
  const active = Boolean(party && party.status === 'active');
  const hostControls = Boolean(active && party?.canControl);

  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-xs min-w-0">
          <Icon name="movie" size={17} className="text-dark-secondary shrink-0" />
          <span className="font-label text-label-md text-dark-on-surface">Watch Party</span>
        </div>
        {active && (
          <span className="font-label text-label-sm text-dark-tertiary truncate">
            Host · {party?.hostName}
          </span>
        )}
      </div>

      {!enabled ? (
        <p className="p-gutter-md rounded-xl bg-dark-surface-container clay-card font-body text-body-sm text-dark-on-surface-variant">
          Connect Convex and a self-hosted Jitsi deployment to sync Watch Party playback.
        </p>
      ) : !active ? (
        canControl ? (
          <form onSubmit={handleStart} className="flex flex-col gap-gutter-sm">
            <input
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://youtube.com/watch?v=..."
              aria-label="Embeddable video URL"
              className="w-full rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-sm py-gutter-xs font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-1 focus:ring-dark-secondary"
            />
            <input
              value={sourceTitle}
              onChange={(event) => setSourceTitle(event.target.value)}
              placeholder="Title (optional)"
              aria-label="Watch Party title"
              className="w-full rounded-xl bg-dark-surface-container-lowest clay-inset px-gutter-sm py-gutter-xs font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-1 focus:ring-dark-secondary"
            />
            <button
              type="submit"
              disabled={busy}
              className="py-gutter-xs rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md disabled:opacity-60"
            >
              {busy ? 'Starting...' : 'Start Watch Party'}
            </button>
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              Public YouTube, Vimeo, or direct MP4/WebM sources only.
            </p>
          </form>
        ) : (
          <p className="p-gutter-md rounded-xl bg-dark-surface-container clay-card font-body text-body-sm text-dark-on-surface-variant">
            Waiting for the host to start a Watch Party.
          </p>
        )
      ) : (
        <div className="flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md text-dark-on-surface truncate">
            {party?.sourceTitle}
          </span>

          <div className="aspect-video w-full overflow-hidden rounded-xl bg-dark-surface-container-lowest">
            {party?.sourceKind === 'youtube' && (
              <div ref={youtubeMountRef} className="h-full w-full" />
            )}
            {party?.sourceKind === 'vimeo' && (
              <iframe
                ref={vimeoFrameRef}
                src={vimeoSrc}
                title={party.sourceTitle}
                className="h-full w-full border-0"
                allow="autoplay; fullscreen; picture-in-picture"
              />
            )}
            {party?.sourceKind === 'video' && (
              <video
                ref={videoRef}
                src={party.embedUrl}
                className="h-full w-full bg-black"
                playsInline
                onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
                onTimeUpdate={(event) => setLocalTime(event.currentTarget.currentTime)}
              />
            )}
          </div>

          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              disabled={!hostControls}
              onClick={() => void handleControl({ isPlaying: !party?.isPlaying })}
              aria-label={party?.isPlaying ? 'Pause for everyone' : 'Play for everyone'}
              className="w-9 h-9 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary disabled:opacity-40 flex items-center justify-center shrink-0"
            >
              <Icon name={party?.isPlaying ? 'pause' : 'play_arrow'} size={17} />
            </button>
            <input
              type="range"
              min={0}
              max={maxTime}
              value={Math.min(Math.round(localTime), maxTime)}
              disabled={!hostControls}
              onChange={(event) => {
                const next = Number(event.target.value);
                setLocalTime(next);
                void handleControl({ positionSeconds: next });
              }}
              aria-label="Watch Party position"
              className="flex-1 min-w-0 accent-dark-primary disabled:opacity-50"
            />
            <select
              value={party?.playbackRate ?? 1}
              disabled={!hostControls}
              onChange={(event) => void handleControl({ playbackRate: Number(event.target.value) })}
              aria-label="Watch Party playback speed"
              className="rounded-lg bg-dark-surface-container clay-pill px-gutter-xs py-1 font-label text-label-sm text-dark-on-surface disabled:opacity-50"
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                <option key={rate} value={rate}>
                  {rate}x
                </option>
              ))}
            </select>
          </div>

          {hostControls && (
            <button
              type="button"
              onClick={() => void onEnd().then((ok) => {
                if (ok) toastRef.current('Watch Party ended.');
              })}
              className="py-gutter-xs rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-error font-label text-label-sm"
            >
              End Watch Party
            </button>
          )}
        </div>
      )}
    </div>
  );
};
