import React, { useState } from 'react';
import { CreatorProfile, DiscoverCrew, WorkspaceScreen } from '../types';
import { ChangeableImage } from '../components/ChangeableImage';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface DiscoverViewProps {
  crews: DiscoverCrew[];
  creators: CreatorProfile[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onToggleJoinCrew: (crewId: string) => void;
  onToggleFollowCreator: (creatorId: string) => void;
  onChangeCrewImage: (crewId: string) => void;
  onCreateCrew: () => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  crews,
  creators,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onToggleJoinCrew,
  onToggleFollowCreator,
  onChangeCrewImage,
  onCreateCrew,
  onStartMeeting,
  onNavigate,
}) => {
  const [category, setCategory] = useState<'all' | 'esports' | 'rpg' | 'indie'>('all');

  const featuredCrew = crews.find((c) => c.featured) || crews[0];
  const trendingCrews = crews.filter((c) => {
    if (c.featured) return false;
    const matchesCat = category === 'all' || c.category === category;
    const matchesSearch =
      !searchQuery.trim() ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const trendingTopics = ['#CyberArena', '#60fpsReplays', '#RaidNight', '#ShaderDev'];

  return (
    <>
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search crews, communities, or tournaments..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        {/* Discover Category Pills */}
        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-xs overflow-x-auto">
            {(
              [
                { id: 'all', label: 'All Crews', icon: 'explore', color: '' },
                { id: 'esports', label: 'Esports & FPS', icon: 'sports_esports', color: 'text-dark-secondary' },
                { id: 'rpg', label: 'RPG & Raids', icon: 'swords', color: 'text-dark-tertiary' },
                { id: 'indie', label: 'Indie Dev', icon: 'code', color: 'text-dark-primary' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full shrink-0 whitespace-nowrap transition-colors ${
                  category === tab.id
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <Icon
                  name={tab.icon}
                  size={15}
                  className={category === tab.id ? '' : tab.color}
                />
                <span className="font-label text-label-md">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onCreateCrew}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-secondary-container text-dark-on-secondary-container clay-pill shrink-0 whitespace-nowrap hover:opacity-90"
          >
            <Icon name="add_circle" size={16} />
            <span className="font-label text-label-md">Create Crew</span>
          </button>
        </div>

        {/* Main Discover Content */}
        <section
          aria-label="Featured and trending crews"
          className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          {featuredCrew && (
            <article className="relative rounded-2xl bg-dark-surface-container-lowest clay-card overflow-hidden">
              <SafeImage
                src={featuredCrew.image}
                alt={`${featuredCrew.name} community banner`}
                fallbackIcon="sports_esports"
                className="w-full h-56 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/85 to-transparent" />

              <span className="absolute top-3 left-3 px-gutter-sm py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-pill">
                <span className="font-label text-label-sm">Featured Crew</span>
              </span>

              <button
                type="button"
                onClick={() => onChangeCrewImage(featuredCrew.id)}
                aria-label={`Change ${featuredCrew.name} cover`}
                className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-dark-surface-container-lowest/90 text-dark-on-surface hover:bg-dark-primary-container hover:text-dark-on-primary-container clay-pill border border-dark-outline-variant/50 transition-colors"
              >
                <Icon name="photo_camera" size={15} />
                <span className="font-label text-label-sm">Change Cover</span>
              </button>

              <div className="absolute bottom-0 inset-x-0 p-gutter-lg pt-gutter-xl bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/95 to-transparent flex flex-wrap items-end justify-between gap-gutter-md">
                <div className="flex flex-col">
                  <h1 className="font-headline text-headline-lg text-dark-on-surface">
                    {featuredCrew.name}
                  </h1>
                  <p className="font-body text-body-md text-dark-on-surface-variant tabular-nums">
                    {featuredCrew.members.toLocaleString()} members · {featuredCrew.online} online ·{' '}
                    {featuredCrew.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleJoinCrew(featuredCrew.id)}
                  className={`inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl transition-all whitespace-nowrap ${
                    featuredCrew.joined
                      ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                      : 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  }`}
                >
                  <Icon
                    name={featuredCrew.joined ? 'check' : 'group_add'}
                    size={18}
                  />
                  <span className="font-label text-label-lg">
                    {featuredCrew.joined ? 'Joined Crew' : 'Join Crew'}
                  </span>
                </button>
              </div>
            </article>
          )}

          {/* Trending Crews Grid */}
          <div className="flex items-center justify-between pt-gutter-xs">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Trending Crews
            </h2>
            <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
              {trendingCrews.length} Verified
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
            {trendingCrews.map((crew) => (
              <article
                key={crew.id}
                className="h-full rounded-2xl bg-dark-surface-container clay-card overflow-hidden flex flex-col justify-between"
              >
                <ChangeableImage
                  src={crew.image}
                  alt={crew.name}
                  fallbackIcon="groups"
                  editLabel={`Change ${crew.name} cover`}
                  buttonPosition="top-right"
                  compact
                  className="w-full h-32 object-cover"
                  onEdit={() => onChangeCrewImage(crew.id)}
                />
                <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
                  <div className="flex flex-col min-w-0">
                    <h3 className="font-title text-title-md text-dark-on-surface truncate">
                      {crew.name}
                    </h3>
                    <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                      {crew.members.toLocaleString()} members · {crew.online} online
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleJoinCrew(crew.id)}
                    className={`px-gutter-md py-1.5 rounded-xl shrink-0 transition-colors ${
                      crew.joined
                        ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                        : 'bg-dark-surface-container-high clay-pill text-dark-secondary hover:text-dark-on-surface'
                    }`}
                  >
                    <span className="font-label text-label-md">
                      {crew.joined ? 'Joined' : 'Join'}
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      </MotionMain>

      {/* 3. RIGHT SIDEBAR — FEATURED CREATORS & TAGS */}
      <MotionAside
        aria-label="Featured creators and trending tags"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Top Creators
            </h2>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill">
              <span className="font-label text-label-sm text-dark-secondary">
                Verified
              </span>
            </span>
          </div>

          <ul className="flex flex-col gap-gutter-sm">
            {creators.map((creator) => (
              <li
                key={creator.id}
                className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  {creator.avatar ? (
                    <SafeImage
                      src={creator.avatar}
                      alt={creator.name}
                      fallbackText={creator.name.slice(0, 2).toUpperCase()}
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0 font-label text-label-sm">
                      {creator.initials}
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-md text-dark-on-surface truncate">
                      {creator.name}
                    </span>
                    <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                      {creator.role}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFollowCreator(creator.id)}
                  className={`px-gutter-sm py-1 rounded-lg font-label text-label-sm shrink-0 transition-colors ${
                    creator.following
                      ? 'bg-dark-surface-container-high clay-pill text-dark-secondary'
                      : 'bg-dark-primary-container text-dark-on-primary-container'
                  }`}
                >
                  {creator.following ? 'Following' : 'Follow'}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Trending Tags */}
        <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
          <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
            Trending Topics
          </span>
          <div className="flex flex-wrap gap-gutter-xs">
            {trendingTopics.map((topic, idx) => (
              <button
                key={topic}
                type="button"
                onClick={() => onNavigate('streams')}
                className={`px-gutter-sm py-1 rounded-full bg-dark-surface-container-lowest clay-inset font-mono text-mono-sm hover:bg-dark-surface-container-high transition-colors ${
                  idx === 0 || idx === 3
                    ? 'text-dark-secondary'
                    : idx === 1
                    ? 'text-dark-primary'
                    : 'text-dark-tertiary'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>
        </div>
      </MotionAside>
    </>
  );
};
