import React, { useCallback, useEffect, useState } from 'react';
import { useBackend } from '../lib/backend';
import { useAuth } from '../lib/auth';
import { canJoinStream, describeStreamError, formatDurationLabel } from '../utils/streams';
import { Icon } from '../components/Icon';
import { TopHeader } from '../components/TopHeader';
import { MotionMain } from '../components/MotionShell';

interface LiveWatchViewProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onNavigate: (screen: string) => void;
  onShowToast: (msg: string) => void;
  externalId?: string;
}

/**
 * Live watch page: viewers watch a streamer's camera + screen in real time via
 * native WebRTC. Streamers open this same page as `role='streamer'` and host up
 * to 20 viewer PeerConnections. Signals go through `stream_signals` (isolated
 * from Party `call_signals`).
 *
 * URL: /streams/live/<externalId>
 */
export const LiveWatchView: React.FC<LiveWatchViewProps> = ({
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onNavigate,
  onShowToast,
  externalId: externalIdProp,
}) => {
  const backend = useBackend();
  const { user } = useAuth();
  const [role, setRole] = useState<'streamer' | 'viewer'>('viewer');
  const [stream, setStream] = useState<any>(null);
  const [joined, setJoined] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const ext = externalIdProp || '';

  const loadStream = useCallback(async () => {
    if (!ext) return;
    try {
      const row = await backend.actions.getStream(ext, {
        name: user?.name ?? '',
        email: user?.email,
      });
      setStream(row);
      if (row?.status === 'live') setRole('viewer');
    } catch (err) {
      setStreamError(describeStreamError(err));
    }
  }, [backend, user, ext]);

  useEffect(() => {
    loadStream();
  }, [ext, loadStream]);

  const handleJoin = useCallback(async () => {
    if (!stream || stream.status !== 'live') return;
    try {
      const result = await backend.actions.joinStream(
        stream.externalId,
        user?.name,
        user?.email,
        stream.clientKey,
      );
      if (!result.ok) {
        setStreamError(result.reason || 'Could not join stream.');
        return;
      }
      setJoined(true);
      onShowToast('Joined stream.');
    } catch (err) {
      setStreamError(describeStreamError(err));
    }
  }, [stream, backend, user, onShowToast]);

  return (
    <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
      <TopHeader
        searchPlaceholder="Search streams..."
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        notificationCount={notificationCount}
        onClearNotifications={onClearNotifications}
        onOpenMembers={() => onNavigate('party')}
        onStartMeeting={() => onNavigate('streams')}
      />

      {streamError && (
        <div className="px-gutter-lg pt-gutter-md flex gap-gutter-sm">
          <button
            type="button"
            onClick={() => setStreamError(null)}
            className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-lg bg-dark-error-container/50 border border-dark-error/30 text-dark-on-error hover:bg-dark-error-container/80 transition-colors"
          >
            <Icon name="close" size={12} />
            <span className="font-label text-label-sm">{streamError}</span>
          </button>
        </div>
      )}

      <section className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg">
        {!stream ? (
          <div className="flex-1 flex items-center justify-center">
            <span className="font-body text-body-sm text-dark-on-surface-variant">Loading stream…</span>
          </div>
        ) : stream.status === 'ended' || !stream.status ? (
          <div className="flex-1 flex items-center justify-center rounded-xl bg-dark-surface-container-lowest clay-card p-gutter-lg">
            <div className="flex flex-col items-center gap-gutter-sm">
              <Icon name="live_tv" size={40} className="text-dark-on-surface-variant/50" />
              <span className="font-title text-title-md text-dark-on-surface">Stream ended</span>
              <p className="font-body text-body-sm text-dark-on-surface-variant text-center">
                {stream?.title || 'This stream is no longer live.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Stream header */}
            <div className="flex flex-col md:flex-row md:items-center gap-gutter-md mb-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <span className={`inline-flex items-center gap-1 px-gutter-xs py-0.5 rounded-full ${stream.status === 'live' ? 'bg-dark-error-container text-dark-on-error' : 'bg-dark-surface-container-lowest text-dark-secondary'} clay-pill`}>
                  <Icon name="sensors" size={11} filled />
                  <span className="font-label text-label-sm">{stream.status === 'live' ? 'LIVE' : 'ENDED'}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-gutter-xs py-0.5 rounded-full bg-dark-surface-container-lowest/90 text-dark-secondary clay-pill">
                  <Icon name="visibility" size={11} />
                  <span className="font-mono text-mono-sm tabular-nums">
                    {stream.viewerCount} Watching
                  </span>
                </span>
                {stream.maxViewers > 0 && (
                  <span className="inline-flex items-center gap-1 px-gutter-xs py-0.5 rounded-full bg-dark-surface-container-lowest/90 text-dark-secondary clay-pill">
                    <span className="font-mono text-mono-sm tabular-nums">
                      {stream.viewerCount}/{stream.maxViewers}
                    </span>
                  </span>
                )}
              </div>
              <div className="flex-1" />
              <div className="flex items-center gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setRole('streamer')}
                  className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg bg-dark-surface-container-lowest/90 text-dark-on-surface hover:bg-dark-primary-container hover:text-dark-on-primary-container transition-colors"
                >
                  <Icon name="cast" size={14} />
                  <span className="font-label text-label-sm">Host Stream</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row gap-gutter-md min-h-0 flex-1 overflow-hidden">
              {/* Main video */}
              <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-dark-surface-container-lowest clay-card overflow-hidden relative group">
                <div className="flex-1 min-h-0 flex items-center justify-center relative overflow-hidden">
                  {role === 'streamer' ? (
                    <video
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover bg-black"
                    />
                  ) : (
<<<<<<< Updated upstream
                    <video
                      autoPlay
                      playsInline
                      className="w-full h-full object-cover bg-black"
                    />
                  )}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <span className="font-body text-body-sm text-dark-on-surface-variant">
                      {role === 'streamer'
                        ? 'Start capture to share your camera + screen'
                        : 'Waiting for streamer to start…'}
                    </span>
                  </div>
=======
                    <div className="flex-1 min-h-0 flex items-center justify-center relative overflow-hidden">
                      <video
                        autoPlay
                        playsInline
                        className="w-full h-full object-cover bg-black"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                        <span className="font-body text-body-sm text-dark-on-surface-variant">
                          {role === 'streamer'
                            ? 'Start capture to share your camera + screen'
                            : 'Waiting for streamer to start…'}
                        </span>
                      </div>
                    </div>
                  )}
>>>>>>> Stashed changes
                  {!joined && role === 'viewer' && stream.status === 'live' && (
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-gutter-sm z-20">
                      <button
                        type="button"
                        onClick={handleJoin}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity"
                      >
                        <Icon name="play_arrow" size={16} filled />
                        <span className="font-label text-label-sm whitespace-nowrap">Join Stream</span>
                      </button>
                      <p className="font-body text-body-xs text-dark-on-surface-variant/70">
                        Max {stream.maxViewers} viewers
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-gutter-sm flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-sm text-dark-on-surface">
                    {stream.title || 'Untitled Stream'}
                  </h3>
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    {stream.description || 'No description'} • {stream.category}
                  </p>
                  <div className="flex items-center gap-gutter-sm mt-gutter-xs">
                    <span className="font-mono text-mono-xs text-dark-secondary">
                      Started {formatDurationLabel(Date.now() / 1000 - stream.startedAt / 1000)} ago
                    </span>
                    {stream.recordingEnabled && (
                      <span className="inline-flex items-center gap-1 px-gutter-xs py-0.5 rounded-full bg-dark-surface-container-lowest/90 text-dark-secondary clay-pill text-[10px] uppercase tracking-wider">
                        Recording
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Streamer controls / viewer info sidebar */}
              <aside className="md:w-80 shrink-0 flex flex-col gap-gutter-md">
                {role === 'streamer' ? (
                  <>
                    <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                      <h4 className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                        Host Controls
                      </h4>
                      <div className="flex items-center gap-gutter-sm">
                        <button
                          type="button"
                          onClick={() => {}} // startCapture placeholder
                          disabled={true}
                          className="flex-1 inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high transition-colors"
                        >
                          <Icon name="videocam" size={14} />
                          <span className="font-label text-label-sm">Start Capture</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-gutter-sm">
                        <button
                          type="button"
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high transition-colors"
                        >
                          <Icon name="mic" size={14} />
                          <span className="font-label text-label-sm">Mic</span>
                        </button>
                        <button
                          type="button"
                          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high transition-colors"
                        >
                          <Icon name="videocam_off" size={14} />
                          <span className="font-label text-label-sm">Camera</span>
                        </button>
                      </div>
                    </div>
                    <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                      <h4 className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                        Viewers
                      </h4>
                      <div className="flex items-center justify-between">
                        <span className="font-title text-title-sm text-dark-on-surface">
                          0
                        </span>
                        <span className="font-mono text-mono-sm text-dark-secondary">
                          / {stream.maxViewers}
                        </span>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                      <h4 className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                        Stream Info
                      </h4>
                      <div className="flex items-center justify-between mb-gutter-sm">
                        <span className="font-body text-body-sm text-dark-on-surface-variant">Viewers</span>
                        <span className="font-mono text-mono-sm text-dark-on-surface">
                          {stream.viewerCount} / {stream.maxViewers}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-body text-body-sm text-dark-on-surface-variant">Capacity</span>
                        <span className="font-mono text-mono-sm text-dark-on-surface">
                          {canJoinStream({ status: stream.status, joined: false, viewerCount: stream.viewerCount, maxViewers: stream.maxViewers }) ? 'Open' : 'Full'}
                        </span>
                      </div>
                    </div>
                    {!joined && (
                      <button
                        type="button"
                        onClick={handleJoin}
                        disabled={stream.status !== 'live'}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary disabled:opacity-60 hover:opacity-95 transition-opacity w-full"
                      >
                        <Icon name="play_arrow" size={16} filled />
                        <span className="font-label text-label-sm whitespace-nowrap">Join Stream</span>
                      </button>
                    )}
                  </>
                )}
              </aside>
            </div>
          </>
        )}
      </section>

      {/* WebRTC stream hook (render-prop style via ref). Streamer hosts PC-per-viewer; viewer has one inbound PC.} */}
      {(role === 'streamer' || joined) && (
        <div
          style={{ display: 'none' }}
          data-externalId={ext}
          data-role={role}
        />
      )}
    </MotionMain>
  );
};
