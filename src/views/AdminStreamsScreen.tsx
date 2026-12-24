import React, { useState } from 'react';
import { ActiveStreamRelay, WorkspaceScreen } from '../types';
import { Icon } from '../components/Icon';
import { MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface AdminStreamsScreenProps {
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

export const AdminStreamsScreen: React.FC<AdminStreamsScreenProps> = ({
  onNavigate,
  onShowToast,
}) => {
  const [streams, setStreams] = useState<ActiveStreamRelay[]>([]);
  const [filter, setFilter] = useState<'all' | 'live' | 'ended'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStream, setSelectedStream] = useState<ActiveStreamRelay | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [loading] = useState(false);
  const [error] = useState<string | null>(null);

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
  };

  const handleSelectStream = (stream: ActiveStreamRelay) => {
    setSelectedStream(stream);
  };

  const handleEndStream = async (externalId?: string) => {
    setDeleting(externalId ?? null);
    try {
      // In real deployment: await backend.actions.endStream(externalId, caller);
      onShowToast(`Stream ${externalId} ended.`);
      setStreams((prev) => prev.filter((s) => s.externalId !== externalId));
      setSelectedStream(null);
      setDeleting(null);
    } catch (err) {
      onShowToast(`Failed to end stream: ${err}`);
      setDeleting(null);
    }
  };

  return (
    <MotionMain className="flex flex-col min-w-0 overflow-hidden">
      <TopHeader
        searchPlaceholder="Search streams..."
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        notificationCount={0}
        onClearNotifications={() => {}}
        onOpenMembers={() => onNavigate('party')}
        onStartMeeting={() => onNavigate('streams')}
      />

      <section className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg">
        <h2 className="font-headline text-headline-md text-dark-on-surface mb-gutter-md">
          Admin Streams
        </h2>
        <p className="font-body text-body-sm text-dark-on-surface-variant">
          Manage live streams and viewer capacity.
        </p>

        {/* Streams Filter Bar */}
        <div className="rounded-xl bg-dark-surface-container-low clay-card px-gutter-md py-2 flex flex-wrap items-center justify-between gap-gutter-xs">
          <div className="flex items-center gap-gutter-xs overflow-x-auto">
            {([
              { id: 'all', label: 'All Streams' },
              { id: 'live', label: 'Live Now' },
              { id: 'ended', label: 'Ended' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full shrink-0 whitespace-nowrap transition-colors ${
                  filter === tab.id
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface'
                }`}
              >
                <span className="font-label text-label-sm">{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => onNavigate('streams')}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high transition-colors"
            >
              <Icon name="arrow_left" size={14} />
              <span className="font-label text-label-sm whitespace-nowrap">Back to Streams</span>
            </button>
          </div>
        </div>

        {loading && (
          <div className="flex-1 flex items-center justify-center">
            <span className="font-body text-body-sm text-dark-on-surface-variant">Loading streams…</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-dark-error-container/40 border border-dark-error/30 p-gutter-sm">
            <span className="font-body text-body-sm text-dark-on-error">{error}</span>
          </div>
        )}

        {streams.length === 0 && !loading && (
          <div className="flex-1 flex items-center justify-center py-8">
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              No streams found. Streams will appear here when live.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          {streams.map((stream) => {
            // Apply filter
            const shows = filter === 'all' || (filter === 'live' && stream.active) || (filter === 'ended' && !stream.active);
            if (!shows) return null;

            return (
              <article
                key={stream.id}
                className="group rounded-2xl bg-dark-surface-container clay-card overflow-hidden hover:ring-2 hover:ring-dark-primary/50 transition-all cursor-pointer"
                onClick={() => handleSelectStream(stream)}
              >
                <div className="relative">
                  {/* Stream status badge */}
                  <span
                    className={`absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                      stream.active ? 'bg-dark-error-container text-dark-on-error' : 'bg-dark-surface-container-lowest text-dark-secondary'} clay-pill`}
                  >
                    <Icon name={stream.active ? 'sensors' : 'live_tv'} size={10} filled />
                    <span className="font-label text-label-xs">{stream.active ? 'LIVE' : 'ENDED'}</span>
                  </span>

                  {/* Stream thumbnail/placeholder */}
                  <div className="h-48 w-full bg-dark-surface-container-lowest aspect-square overflow-hidden">
                    <SafeImage
                      src={stream.thumbnail || '/placeholder-stream.jpg'}
                      alt={stream.title || 'Stream'}
                      fallbackIcon="live_tv"
                      className="w-full h-full object-cover"
                    />
                    {stream.active && (
                      <div className="absolute inset-0 bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/85 to-transparent" />
                    )}
                  </div>

                  {/* Stream info overlay */}
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-title text-title-sm text-dark-on-surface truncate">{stream.title || 'Untitled'}</h3>
                        <p className="font-body text-body-xs text-dark-on-surface-variant">
                          {stream.externalId || 'no-id'} · {stream.active ? `${stream.viewers} watching` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-mono-xs text-dark-secondary">
                          {stream.active ? `${stream.viewers}/20` : '—'}
                        </span>
                        {stream.active && (
                          <button
                            type="button"
                            disabled={deleting === stream.externalId}
                            onClick={() => handleEndStream(stream.externalId)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-dark-error-container text-dark-on-error clay-pill text-[10px] uppercase tracking-wider"
                          >
                            <Icon name="stop" size={10} />
                            End
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3">
                  <h3 className="font-title text-title-sm text-dark-on-surface line-clamp-1 truncate">{stream.title || 'Untitled'}</h3>
                  <p className="font-body text-body-xs text-dark-on-surface-variant">
                    {stream.externalId || 'no external id'}
                  </p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="font-mono text-mono-xs text-dark-secondary">
                      {stream.active ? `Viewers: ${stream.viewers}/20` : '—'}
                    </span>
                    {!stream.active && (
                      <span className="font-mono text-mono-xs text-dark-secondary">Ended</span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Selected Stream Detail Panel */}
        {selectedStream && (
          <div className="mt-6 rounded-2xl bg-dark-surface-container-low clay-card p-gutter-lg">
            <h3 className="font-headline text-headline-sm text-dark-on-surface mb-3">
              {selectedStream.title || 'Stream Details'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="font-body text-body-sm text-dark-on-surface-variant">External ID</p>
                <p className="font-mono text-mono-sm text-dark-on-surface">{selectedStream.externalId || '—'}</p>
              </div>
              <div>
                <p className="font-body text-body-sm text-dark-on-surface-variant">Status</p>
                <p className={`font-mono text-mono-sm ${selectedStream.active ? 'text-dark-on-success' : 'text-dark-error'}`}>
                  {selectedStream.active ? 'Live' : 'Ended'}
                </p>
              </div>
              <div>
                <p className="font-body text-body-sm text-dark-on-surface-variant">Max Viewers</p>
                <p className="font-mono text-mono-sm text-dark-on-surface">
                  20
                </p>
              </div>
              <div>
                <p className="font-body text-body-sm text-dark-on-surface-variant">Current Viewers</p>
                <p className="font-mono text-mono-sm text-dark-on-surface">
                  {selectedStream.active ? selectedStream.viewers : '—'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                handleEndStream(selectedStream.externalId);
                onNavigate('admin-streams');
              }}
              className="w-full py-2 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity mt-3">
              <Icon name="stop" size={14} /> End Selected Stream
            </button>
          </div>
        )}
      </section>
    </MotionMain>
  );
};
