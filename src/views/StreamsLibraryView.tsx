
import React, { useState } from 'react';
import { ReplayClip, WorkspaceScreen } from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';

interface StreamsLibraryViewProps {
  replays: ReplayClip[];
  featuredStreamImage: string;
  userAvatar?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onOpenReplay: (replayId: string) => void;
  onChangeFeaturedStreamImage: () => void;
  onChangeReplayThumbnail: (replayId: string) => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

export const StreamsLibraryView: React.FC<StreamsLibraryViewProps> = ({
  replays,
  searchQuery,
  onSearchChange,
  onOpenReplay,
  onStartMeeting: _onStartMeeting,
}) => {
  void _onStartMeeting;
  const [filter, setFilter] = useState<
    'all' | 'live' | 'replay' | 'highlight'
  >('all');

  const [sortBy, setSortBy] = useState<'latest' | 'views'>('latest');

  // Filter and sort replay data.
  const filteredReplays = replays
    .filter((clip) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'live' && clip.status === 'live') ||
        (filter === 'replay' && clip.category === 'replay') ||
        (filter === 'highlight' && clip.category === 'highlight');

      const query = searchQuery.trim().toLowerCase();

      const matchesQuery =
        !query ||
        clip.title.toLowerCase().includes(query) ||
        clip.authorName.toLowerCase().includes(query);

      return matchesFilter && matchesQuery;
    })
    .sort((a, b) =>
      sortBy === 'views' ? b.views - a.views : 0
    );

  // Computed sections.
  const liveStreams = filteredReplays.filter(
    (clip) => clip.status === 'live'
  );

  const replayClips = filteredReplays.filter(
    (clip) => clip.category === 'replay' && clip.status !== 'live'
  );

  const highlightClips = filteredReplays.filter(
    (clip) => clip.category === 'highlight'
  );

  // Capture statistics.
  const totalStreamedHours = Math.floor(
    filteredReplays.reduce(
      (sum, clip) => sum + (clip.durationSec || 0),
      0
    ) / 3600
  );

  const savedClipsCount = filteredReplays.filter(
    (clip) => clip.saved
  ).length;

  const queuedCount = filteredReplays.filter(
    (clip) => clip.status === 'queued'
  ).length;

  const liveCount = filteredReplays.filter(
    (clip) => clip.status === 'live'
  ).length;

  // Reusable empty state.
  const EmptyState = ({
    icon,
    heading,
    description,
    actionLabel,
    onAction,
  }: {
    icon: string;
    heading: string;
    description: string;
    actionLabel?: string;
    onAction?: () => void;
  }) => (
    <div className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-6 text-center">
      <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
        <Icon
          name={icon}
          size={20}
          className="text-[var(--text-secondary)]"
        />
      </div>

      <h3 className="mb-1 font-title text-title-sm text-[var(--text-primary)]">
        {heading}
      </h3>

      <p className="font-body text-body-xs text-[var(--text-secondary)]">
        {description}
      </p>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 inline-flex items-center gap-1 rounded-lg bg-[#A3E635] px-3 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#84CC16]"
        >
          <Icon name="play_arrow" size={14} />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );

  const tabs = [
    { id: 'all', label: 'All Streams', icon: 'live_tv' },
    { id: 'live', label: 'Live Now', icon: 'sensors' },
    { id: 'replay', label: 'Saved Replays', icon: 'replay' },
    { id: 'highlight', label: 'Highlights', icon: 'bolt' },
  ] as const;

  return (
    <>
      <MotionMain className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">

        {/* Top Toolbar */}
        <header className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] backdrop-blur-sm">
          <div className="mx-auto w-full max-w-7xl px-4 py-2.5 sm:px-6 lg:px-8">

            {/* Search */}
            <div className="flex w-full items-center gap-4">

              {/* Search Bar */}
              <div className="relative flex min-w-0 flex-1 items-center">
                <Icon
                  name="search"
                  size={16}
                  className="pointer-events-none absolute left-3 text-[var(--text-secondary)]"
                />

                <input
                  type="text"
                  value={searchQuery}
                  placeholder="Search streams, replays, or players..."
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="h-10 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-2 pl-10 pr-4 text-sm text-[var(--text-primary)] outline-none transition-all placeholder:text-[var(--text-secondary)] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/20"
                />
              </div>
            </div>

            {/* Horizontally Centered Navigation */}
            <nav
              aria-label="Streams navigation"
              className="mt-2 flex w-full items-center justify-center gap-2 overflow-x-auto"
            >
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  aria-pressed={filter === tab.id}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    filter === tab.id
                      ? 'bg-[#A3E635] text-[#0F172A] font-semibold'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    name={tab.icon}
                    size={13}
                    className={
                      filter === tab.id
                        ? 'text-[#0F172A]'
                        : 'text-[var(--text-secondary)]'
                    }
                  />
                  <span>{tab.label}</span>
                </button>
              ))}
            </nav>

          </div>
        </header>

        {/* Main Content */}
        <div className="mx-auto w-full max-w-7xl flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">

          {/* Live Streams */}
          <section className="mb-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-dark-on-surface">
                Live Streams
              </h2>

              {liveStreams.length > 0 && (
                <span className="font-mono text-mono-xs tabular-nums text-dark-secondary">
                  {liveStreams.length} Live
                </span>
              )}
            </div>

            {liveStreams.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {liveStreams.map((stream) => (
                  <article
                    key={stream.id}
                    className="group cursor-pointer overflow-hidden rounded-2xl bg-dark-surface-container transition-shadow hover:shadow-lg"
                    onClick={() => onOpenReplay(stream.id)}
                  >
                    <SafeImage
                      src={stream.thumbnail}
                      alt={stream.title}
                      fallbackIcon="live_tv"
                      className="h-48 w-full rounded-t-2xl object-cover transition-opacity group-hover:opacity-80"
                    />

                    <div className="flex flex-col gap-2 p-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded bg-dark-surface-container-lowest px-2 py-1 text-xs text-dark-secondary">
                          <Icon name="sensors" size={10} />
                          {liveCount} Watching
                        </span>

                        <span className="text-[10px] font-semibold uppercase tracking-wider text-red-400">
                          LIVE
                        </span>
                      </div>

                      <h3 className="truncate font-title text-title-sm text-dark-on-surface">
                        {stream.title}
                      </h3>

                      <p className="font-body text-body-xxs text-dark-on-surface-variant">
                        {stream.authorName} · {stream.zoneName}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon="live_tv"
                heading="No Live Streams"
                description="Nobody is streaming right now. Check back later when your squad goes live."
              />
            )}
          </section>

          {/* Recent Replays */}
          <section className="mb-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-headline-sm text-dark-on-surface">
                Recent Replays &amp; VODs
              </h2>

              <div className="flex items-center gap-2">
                <span className="font-mono text-mono-xs tabular-nums text-dark-secondary">
                  {replayClips.length} Clips
                </span>

                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'latest' | 'views')
                  }
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:ring-2 focus:ring-[#0284C7]/30"
                  aria-label="Sort replays"
                >
                  <option value="latest">Latest</option>
                  <option value="views">Most Viewed</option>
                </select>
              </div>
            </div>

            {replayClips.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {replayClips.map((clip) => (
                  <article
                    key={clip.id}
                    className="group cursor-pointer overflow-hidden rounded-2xl bg-dark-surface-container transition-shadow hover:shadow-lg"
                    onClick={() => onOpenReplay(clip.id)}
                  >
                    <SafeImage
                      src={clip.thumbnail}
                      alt={clip.title}
                      fallbackIcon="movie"
                      className="h-48 w-full rounded-t-2xl object-cover transition-opacity group-hover:opacity-80"
                    />

                    <div className="flex flex-col gap-2 p-3">
                      <h3 className="truncate font-title text-title-sm text-dark-on-surface">
                        {clip.title}
                      </h3>

                      <p className="font-body text-body-xxs text-dark-on-surface-variant">
                        {clip.authorName} · {clip.ageLabel}
                      </p>

                      <div className="flex items-center justify-between">
                        <span className="font-mono text-mono-xxs text-dark-secondary">
                          {clip.durationLabel}
                        </span>

                        <span className="text-[10px] text-dark-on-surface-variant">
                          {clip.viewsLabel} Views
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon="movie"
                heading="No Replays Yet"
                description="Your saved recordings will appear here after your streams."
              />
            )}
          </section>

          {/* Highlights */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-dark-on-surface">
                Highlights
              </h2>

              {highlightClips.length > 0 && (
                <span className="font-mono text-mono-xs tabular-nums text-dark-secondary">
                  {highlightClips.length} Highlights
                </span>
              )}
            </div>

            {highlightClips.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {highlightClips.map((clip) => (
                  <article
                    key={clip.id}
                    className="group cursor-pointer overflow-hidden rounded-2xl bg-dark-surface-container transition-shadow hover:shadow-lg"
                    onClick={() => onOpenReplay(clip.id)}
                  >
                    <SafeImage
                      src={clip.thumbnail}
                      alt={clip.title}
                      fallbackIcon="medal"
                      className="h-48 w-full rounded-t-2xl object-cover transition-opacity group-hover:opacity-80"
                    />

                    <div className="flex flex-col gap-2 p-3">
                      <h3 className="truncate font-title text-title-sm text-dark-on-surface">
                        {clip.title}
                      </h3>

                      <p className="font-body text-body-xxs text-dark-on-surface-variant">
                        {clip.authorName} · Highlight
                      </p>

                      <div className="flex items-center justify-between">
                        <span className="font-mono text-mono-xxs text-dark-secondary">
                          {clip.durationLabel}
                        </span>

                        <span className="text-[10px] text-dark-on-surface-variant">
                          {clip.viewsLabel} Views
                        </span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon="bolt"
                heading="No Highlights Yet"
                description="Capture your best moments and turn them into shareable clips."
              />
            )}
          </section>

        </div>
      </MotionMain>

      {/* Right-Side Capture Stats */}
      <MotionAside
        aria-label="Stream queue and active streamers"
        className="flex w-80 max-w-full shrink-0 flex-col overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        <div className="flex flex-col gap-3">

          {/* Capture Stats */}
          <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Capture Stats
              </span>

              <span className="cursor-pointer text-xs text-[var(--accent-cobalt)] hover:underline">
                See All
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-[var(--border-subtle)] pt-3">

              {/* Hours Streamed */}
              <div className="flex min-w-0 flex-col gap-1">
                <span className="whitespace-nowrap text-2xl font-bold leading-tight text-[#0284C7] dark:text-[#45C9ED]">
                  {totalStreamedHours}h
                </span>

                <span className="text-xs leading-snug text-[var(--text-secondary)]">
                  Hours Streamed
                </span>
              </div>

              {/* Saved Clips */}
              <div className="flex min-w-0 flex-col gap-1">
                <span className="whitespace-nowrap text-2xl font-bold leading-tight text-[#4D7C0F] dark:text-[#A3E635]">
                  {savedClipsCount}
                </span>

                <span className="text-xs leading-snug text-[var(--text-secondary)]">
                  Saved Clips
                </span>
              </div>

            </div>
          </article>

          {/* Up Next */}
          <article className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Up Next
            </span>

            {queuedCount > 0 ? (
              <span className="font-mono text-mono-xxs text-[var(--accent-cobalt)]">
                {queuedCount} Queued
              </span>
            ) : (
              <span className="font-body text-body-xxs text-[var(--text-secondary)]">
                No clips queued yet
              </span>
            )}
          </article>

          {/* Squad Streamers */}
          <article className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Squad Streamers
            </span>

            {liveCount > 0 ? (
              <span className="font-mono text-mono-xxs text-[var(--accent-cobalt)]">
                {liveCount} Live
              </span>
            ) : (
              <span className="font-body text-body-xxs text-[var(--text-secondary)]">
                No squad streamers are live right now
              </span>
            )}
          </article>

        </div>
      </MotionAside>
    </>
  );
};
