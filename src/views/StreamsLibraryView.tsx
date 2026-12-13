import React, { useState } from 'react';
import { IMAGES } from '../data/mockData';
import { ReplayClip, WorkspaceScreen } from '../types';
import { resolveCustomImage } from '../utils/imageLogic';
import { ChangeableImage } from '../components/ChangeableImage';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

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
  featuredStreamImage,
  userAvatar,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onOpenReplay,
  onChangeFeaturedStreamImage,
  onChangeReplayThumbnail,
  onStartMeeting,
  onNavigate,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<'all' | 'live' | 'replay' | 'highlight'>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'views'>('latest');

  const filteredReplays = replays
    .filter((clip) => {
      const matchesFilter =
        filter === 'all' || filter === 'live' || clip.category === filter;
      const matchesQuery =
        !searchQuery.trim() ||
        clip.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        clip.authorName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesFilter && matchesSearchQuery(matchesQuery);
    })
    .sort((a, b) => (sortBy === 'views' ? b.views - a.views : 0));

  function matchesSearchQuery(val: boolean) {
    return val;
  }

  return (
    <>
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search streams, replays, or players..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        {/* Stream Category Filter Row */}
        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div
            className="flex items-center gap-gutter-xs overflow-x-auto"
            role="tablist"
            aria-label="Stream library filters"
          >
            {(
              [
                { id: 'all', label: 'All Streams', icon: 'live_tv', color: '' },
                { id: 'live', label: 'Live Now', icon: 'sensors', color: 'text-dark-tertiary' },
                { id: 'replay', label: 'Saved Replays', icon: 'replay', color: 'text-dark-secondary' },
                { id: 'highlight', label: 'Highlights', icon: 'bolt', color: 'text-dark-primary' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full shrink-0 whitespace-nowrap transition-colors ${
                  filter === tab.id
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface'
                }`}
              >
                <Icon
                  name={tab.icon}
                  size={15}
                  className={filter === tab.id ? '' : tab.color}
                />
                <span className="font-label text-label-md">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onStartMeeting}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90 transition-opacity shrink-0 whitespace-nowrap"
          >
            <Icon name="cast" size={16} />
            <span className="font-label text-label-md">Go Live</span>
          </button>
        </div>

        {/* Main Stream Library & Replays Content */}
        <section
          aria-label="Featured stream and replay library"
          className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          {/* Featured Live Stream Hero */}
          <article className="relative rounded-2xl bg-dark-surface-container-lowest clay-card overflow-hidden">
            <SafeImage
              src={resolveCustomImage(featuredStreamImage, IMAGES.streamFeaturedCyber)}
              alt="Cyber-Arena Pro Scrim live stream"
              fallbackIcon="live_tv"
              className="w-full h-60 object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/85 to-transparent" />

            <div className="absolute top-3 left-3 flex items-center gap-gutter-sm">
              <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-dark-error-container text-dark-on-error-container clay-pill">
                <Icon name="sensors" size={13} filled />
                <span className="font-label text-label-sm">LIVE</span>
              </span>
              <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-dark-surface-container-lowest/90 text-dark-secondary clay-pill">
                <Icon name="visibility" size={13} />
                <span className="font-mono text-mono-sm tabular-nums">
                  1,428 Watching
                </span>
              </span>
            </div>

            <div className="absolute top-3 right-3 z-20 flex items-center gap-gutter-xs">
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container-lowest/90 text-dark-on-surface clay-pill">
                <span className="font-mono text-mono-sm tabular-nums">
                  1080p · 60fps
                </span>
              </span>
              <button
                type="button"
                onClick={onChangeFeaturedStreamImage}
                aria-label="Change featured stream cover"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-dark-surface-container-lowest/90 text-dark-on-surface hover:bg-dark-primary-container hover:text-dark-on-primary-container clay-pill border border-dark-outline-variant/50 transition-colors"
              >
                <Icon name="photo_camera" size={14} />
                <span className="font-label text-label-sm">Change</span>
              </button>
            </div>

            <div className="absolute bottom-0 inset-x-0 p-gutter-lg pt-gutter-xl bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/90 to-transparent flex flex-wrap items-end justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md min-w-0">
                <SafeImage
                  src={userAvatar || IMAGES.avatarTrishit}
                  alt="Trishit Karmakar"
                  fallbackText="TK"
                  className="w-11 h-11 rounded-full object-cover ring-2 ring-online shrink-0"
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-sm text-dark-secondary uppercase tracking-wider">
                    Featured Stream · Gaming Zone
                  </span>
                  <h1 className="font-headline text-headline-lg text-dark-on-surface text-balance">
                    Cyber-Arena Finals — Squad Scrim
                  </h1>
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    Trishit Karmakar · Ranked 4v4 · Started 24m ago
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-gutter-sm shrink-0">
                <button
                  type="button"
                  onClick={() => onShowToast('Clipped last 30s at 1080p60 to Replay Vault!')}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container text-dark-on-surface clay-pill hover:bg-dark-surface-container-high transition-colors"
                >
                  <Icon name="content_cut" size={16} className="text-dark-secondary" />
                  <span className="font-label text-label-md whitespace-nowrap">
                    Clip Moment
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onStartMeeting}
                  className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity"
                >
                  <Icon name="play_arrow" size={18} filled />
                  <span className="font-label text-label-lg whitespace-nowrap">
                    Watch Stream
                  </span>
                </button>
              </div>
            </div>
          </article>

          {/* Section Header */}
          <div className="flex items-center justify-between pt-gutter-xs">
            <div className="flex items-center gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Recent Replays & VODs
              </h2>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill">
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  {filteredReplays.length} Clips
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSortBy((prev) => (prev === 'latest' ? 'views' : 'latest'))}
              className="inline-flex items-center gap-gutter-xs text-dark-secondary hover:underline"
            >
              <span className="font-label text-label-md">
                Sort: {sortBy === 'latest' ? 'Latest' : 'Most Viewed'}
              </span>
              <Icon name="expand_more" size={16} />
            </button>
          </div>

          {/* 2x2 Replays Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
            {filteredReplays.map((clip) => (
              <article
                key={clip.id}
                onClick={() => onOpenReplay(clip.id)}
                className="h-full rounded-2xl bg-dark-surface-container clay-card overflow-hidden flex flex-col justify-between cursor-pointer hover:ring-2 hover:ring-dark-primary/50 transition-all"
              >
                <div className="relative">
                  <ChangeableImage
                    src={clip.thumbnail}
                    alt={`${clip.title} replay thumbnail`}
                    fallbackIcon="movie"
                    editLabel={`Change ${clip.title} thumbnail`}
                    buttonPosition="top-right"
                    compact
                    className="w-full h-36 object-cover"
                    onEdit={() => onChangeReplayThumbnail(clip.id)}
                  />
                  <span
                    className={`absolute top-2.5 left-2.5 px-gutter-sm py-0.5 rounded-full ${clip.badgeStyleClass}`}
                  >
                    <span className="font-label text-label-sm">{clip.badgeLabel}</span>
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 px-gutter-sm py-0.5 rounded-md bg-dark-surface-container-lowest/90 text-dark-on-surface">
                    <span className="font-mono text-mono-sm tabular-nums">
                      {clip.durationLabel}
                    </span>
                  </span>
                </div>

                <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    {clip.authorAvatar ? (
                      <SafeImage
                        src={clip.authorAvatar}
                        alt={clip.authorName}
                        fallbackText={clip.authorName.slice(0, 2).toUpperCase()}
                        className="w-9 h-9 rounded-full object-cover ring-2 ring-dark-primary/50 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                        <span className="font-label text-label-sm">
                          {clip.authorInitials || 'MN'}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col min-w-0">
                      <h3 className="font-title text-title-md text-dark-on-surface truncate">
                        {clip.title}
                      </h3>
                      <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums truncate">
                        {clip.authorName} · {clip.viewsLabel} · {clip.ageLabel}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Play ${clip.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenReplay(clip.id);
                    }}
                    className="w-9 h-9 rounded-xl bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-primary-container hover:text-dark-on-primary-container flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Icon name="play_arrow" size={18} filled />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </MotionMain>

      {/* 3. RIGHT SIDEBAR — STREAM QUEUE & CREATORS */}
      <MotionAside
        aria-label="Stream queue and active streamers"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Replay Vault
            </h2>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="px-gutter-sm py-gutter-xs rounded-md bg-dark-surface-container clay-pill text-dark-secondary hover:bg-dark-surface-container-high transition-colors"
            >
              <span className="font-label text-label-sm">See All</span>
            </button>
          </div>

          <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                Capture Stats
              </span>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container">
                <span className="font-label text-label-sm">60fps Ready</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col">
                <span className="font-headline text-headline-md text-dark-secondary tabular-nums">
                  18.4h
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  Streamed
                </span>
              </div>
              <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col">
                <span className="font-headline text-headline-md text-dark-primary tabular-nums">
                  42
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  Saved Clips
                </span>
              </div>
            </div>
          </article>

          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between px-gutter-xs">
              <h3 className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                Up Next
              </h3>
              <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                3 Queued
              </span>
            </div>

            <ul className="flex flex-col gap-gutter-sm">
              {[
                { id: 'rep-1', title: 'Overtime Ace', meta: '02:14 · Aarav', thumb: IMAGES.replayFpsClutch },
                { id: 'rep-3', title: 'Apex Drift Run', meta: '04:50 · Trishit', thumb: IMAGES.replayRacingDrift },
                { id: 'rep-2', title: 'Boss Phase 3', meta: '06:32 · Riya', thumb: IMAGES.replayRpgRaid },
              ].map((q) => (
                <li
                  key={q.title}
                  onClick={() => onOpenReplay(q.id)}
                  className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center gap-gutter-sm cursor-pointer hover:bg-dark-surface-container-high transition-colors"
                >
                  <SafeImage
                    src={q.thumb}
                    alt={q.title}
                    fallbackIcon="play_circle"
                    className="w-16 h-10 rounded-lg object-cover shrink-0"
                  />
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-label text-label-md text-dark-on-surface truncate">
                      {q.title}
                    </span>
                    <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                      {q.meta}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Play ${q.title}`}
                    className="w-8 h-8 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary flex items-center justify-center shrink-0"
                  >
                    <Icon name="play_arrow" size={16} filled />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-dark-outline-variant/50">
          <div className="flex items-center justify-between px-gutter-xs">
            <h3 className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
              Squad Streamers
            </h3>
            <span className="font-label text-label-sm text-dark-tertiary tabular-nums">
              2 Live
            </span>
          </div>

          <ul className="flex flex-col gap-gutter-xs">
            <li
              onClick={onStartMeeting}
              className="flex items-center justify-between p-gutter-xs rounded-xl hover:bg-dark-surface-container transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div className="relative shrink-0">
                  <SafeImage
                    src={IMAGES.avatarRiya}
                    alt="Riya Sharma"
                    fallbackText="RS"
                    className="w-8 h-8 rounded-full object-cover"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-online ring-2 ring-dark-surface-container-low" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Riya Sharma
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Crystal Citadel
                  </span>
                </div>
              </div>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-error-container text-dark-on-error-container">
                <span className="font-label text-label-sm">LIVE</span>
              </span>
            </li>

            <li
              onClick={() => onOpenReplay('rep-1')}
              className="flex items-center justify-between p-gutter-xs rounded-xl hover:bg-dark-surface-container transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div className="relative shrink-0">
                  <SafeImage
                    src={IMAGES.avatarAarav}
                    alt="Aarav"
                    fallbackText="AA"
                    className="w-8 h-8 rounded-full object-cover"
                  />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-online ring-2 ring-dark-surface-container-low" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Aarav
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Neon District
                  </span>
                </div>
              </div>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill text-dark-secondary">
                <span className="font-label text-label-sm">VOD</span>
              </span>
            </li>
          </ul>
        </div>
      </MotionAside>
    </>
  );
};
