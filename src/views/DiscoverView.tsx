import React, { useEffect, useState } from 'react';
import {
  CreatorProfile,
  DiscoverCrew,
  FriendActionResult,
  FriendProfile,
  WorkspaceScreen,
} from '../types';
import { ChangeableImage } from '../components/ChangeableImage';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { UserAvatar } from '../components/UserAvatar';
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
  friendSuggestions?: FriendProfile[];
  onAddSuggestedFriend?: (friend: FriendProfile) => Promise<FriendActionResult>;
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
  friendSuggestions = [],
  onAddSuggestedFriend,
  onStartMeeting,
  onNavigate,
}) => {
  const [category, setCategory] = useState<'all' | 'esports' | 'rpg' | 'indie'>('all');
  const [sentFriendIds, setSentFriendIds] = useState<string[]>([]);
  const [friendBusyId, setFriendBusyId] = useState<string | null>(null);

  useEffect(() => {
    setSentFriendIds((prev) =>
      prev.filter((id) => !friendSuggestions.some((friend) => friend.id === id))
    );
  }, [friendSuggestions]);

  const addSuggestedFriend = async (friend: FriendProfile) => {
    if (!onAddSuggestedFriend || friendBusyId) return;
    setFriendBusyId(friend.id);
    try {
      const result = await onAddSuggestedFriend(friend);
      if (result.status === 'sent' || result.status === 'accepted' || result.status === 'already_sent') {
        setSentFriendIds((prev) => (prev.includes(friend.id) ? prev : [...prev, friend.id]));
      }
    } finally {
      setFriendBusyId(null);
    }
  };

  const featuredCrew = crews.find((c) => c.featured) || crews[0];
  const trendingCrews = crews.filter((c) => {
    if (c.featured) return false;
    const matchesCat = category === 'all' || c.category === category;
    const matchesSearch =
      !searchQuery.trim() ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const trendingTopics: string[] = [];

  return (
    <>
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search crews, communities, or tournaments..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('party')}
          onStartMeeting={onStartMeeting}
        />

        {/* Discover Category Pills - tighter */}
        <div className="rounded-xl bg-dark-surface-container-low clay-card px-gutter-md py-2 flex flex-wrap items-center justify-between gap-gutter-xs">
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
                className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full shrink-0 whitespace-nowrap transition-colors ${
                  category === tab.id
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <Icon
                  name={tab.icon}
                  size={13}
                  className={category === tab.id ? '' : tab.color}
                />
                <span className="font-label text-label-sm">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onCreateCrew}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg bg-dark-secondary-container text-dark-on-secondary-container clay-pill shrink-0 whitespace-nowrap hover:opacity-90"
          >
            <Icon name="add_circle" size={14} />
            <span className="font-label text-label-sm">Create Crew</span>
          </button>
        </div>

        {/* Main Discover Content - tighter */}
        <section
          aria-label="Featured and trending crews"
          className="flex-1 flex flex-col gap-gutter-sm rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          {featuredCrew && (
            <article className="relative rounded-xl bg-dark-surface-container-lowest clay-card overflow-hidden">
              <SafeImage
                src={featuredCrew.image}
                alt={`${featuredCrew.name} community banner`}
                fallbackIcon="sports_esports"
                className="w-full h-48 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/85 to-transparent" />

              <span className="absolute top-2 left-2 px-gutter-xs py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-pill">
                <span className="font-label text-label-sm">Featured Crew</span>
              </span>

              <button
                type="button"
                onClick={() => onChangeCrewImage(featuredCrew.id)}
                aria-label={`Change ${featuredCrew.name} cover`}
                className="absolute top-2 right-2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-dark-surface-container-lowest/90 text-dark-on-surface hover:bg-dark-primary-container hover:text-dark-on-primary-container clay-pill border border-dark-outline-variant/50 transition-colors"
              >
                <Icon name="photo_camera" size={13} />
                <span className="font-label text-label-sm">Change Cover</span>
              </button>

              <div className="absolute bottom-0 inset-x-0 p-gutter-md pt-gutter-lg bg-gradient-to-t from-dark-surface-container-lowest via-dark-surface-container-lowest/95 to-transparent flex flex-wrap items-end justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <h1 className="font-headline text-headline-md text-dark-on-surface">
                    {featuredCrew.name}
                  </h1>
                  <p className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                    {featuredCrew.members.toLocaleString()} / {featuredCrew.maxMembers.toLocaleString()} members ·{' '}
                    {featuredCrew.online} online ·{' '}
                    {featuredCrew.visibility === 'private' ? 'Private' : 'Public'} ·{' '}
                    {featuredCrew.description}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!featuredCrew.joined && featuredCrew.members >= featuredCrew.maxMembers}
                  onClick={() =>
                    featuredCrew.joined
                      ? onNavigate('party')
                      : onToggleJoinCrew(featuredCrew.id)
                  }
                  className={`inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded-lg transition-all whitespace-nowrap disabled:opacity-50 ${
                    featuredCrew.joined
                      ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                      : 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  }`}
                >
                  <Icon
                    name={featuredCrew.joined ? 'check' : 'group_add'}
                    size={16}
                  />
                  <span className="font-label text-label-md">
                    {featuredCrew.joined
                      ? 'Open Crew'
                      : featuredCrew.members >= featuredCrew.maxMembers
                      ? 'Crew Full'
                      : 'Join Crew'}
                  </span>
                </button>
              </div>
            </article>
          )}

          {/* Trending Crews Grid - tighter */}
          <div className="flex items-center justify-between pt-1">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">
              Trending Crews
            </h2>
            <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
              {trendingCrews.length} Crews
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm items-stretch">
            {trendingCrews.map((crew) => (
              <article
                key={crew.id}
                className="h-full rounded-xl bg-dark-surface-container clay-card overflow-hidden flex flex-col justify-between"
              >
                <ChangeableImage
                  src={crew.image}
                  alt={crew.name}
                  fallbackIcon="groups"
                  editLabel={`Change ${crew.name} cover`}
                  buttonPosition="top-right"
                  compact
                  className="w-full h-28 object-cover"
                  onEdit={() => onChangeCrewImage(crew.id)}
                />
                <div className="p-3 flex items-center justify-between gap-gutter-sm">
                  <div className="flex flex-col min-w-0">
                    <h3 className="font-title text-title-sm text-dark-on-surface truncate">
                      {crew.name}
                    </h3>
                    <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                      {crew.members.toLocaleString()} / {crew.maxMembers.toLocaleString()} members ·{' '}
                      {crew.online} online · {crew.visibility === 'private' ? 'Private' : 'Public'}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!crew.joined && crew.members >= crew.maxMembers}
                    onClick={() =>
                      crew.joined ? onNavigate('party') : onToggleJoinCrew(crew.id)
                    }
                    className={`px-gutter-sm py-1.5 rounded-lg shrink-0 transition-colors disabled:opacity-50 ${
                      crew.joined
                        ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                        : 'bg-dark-surface-container-high clay-pill text-dark-secondary hover:text-dark-on-surface'
                    }`}
                  >
                    <span className="font-label text-label-sm">
                      {crew.joined
                        ? 'Open'
                        : crew.members >= crew.maxMembers
                        ? 'Full'
                        : 'Join'}
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>
          {trendingCrews.length === 0 && (
            <p className="p-3 rounded-lg bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
              No public crews to show yet. Use Create Crew to start one.
            </p>
          )}
        </section>
      </MotionMain>

      {/* 3. RIGHT SIDEBAR — FEATURED CREATORS & TAGS - tighter */}
      <MotionAside
        aria-label="Featured creators and trending tags"
        className="flex flex-col justify-between gap-gutter-sm rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">
              Top Creators
            </h2>
            <span className="px-gutter-xs py-1 rounded-full bg-dark-surface-container clay-pill">
              <span className="font-label text-label-sm text-dark-secondary">
                Verified
              </span>
            </span>
          </div>

          <ul className="flex flex-col gap-1.5">
            {creators.map((creator) => (
              <li
                key={creator.id}
                className="p-2.5 rounded-lg bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  {creator.avatar ? (
                    <SafeImage
                      src={creator.avatar}
                      alt={creator.name}
                      fallbackText={creator.name.slice(0, 2).toUpperCase()}
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0 font-label text-label-sm">
                      {creator.initials}
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-sm text-dark-on-surface truncate">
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
                  className={`px-gutter-xs py-1 rounded font-label text-label-sm shrink-0 transition-colors ${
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

        {/* Compact Suggested Friends card */}
        <div className="p-3 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
              Suggested Friends
            </span>
            <button
              type="button"
              onClick={() => onNavigate('friends')}
              className="font-label text-label-sm text-dark-secondary hover:underline"
            >
              View All
            </button>
          </div>
          {friendSuggestions.length === 0 ? (
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              No suggestions right now.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {friendSuggestions.slice(0, 3).map((friend) => {
                const sent = sentFriendIds.includes(friend.id);
                return (
                  <li key={friend.id} className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <UserAvatar
                        userId={friend.id}
                        name={friend.name}
                        avatarUrl={friend.avatarUrl}
                        avatarUpdatedAt={friend.avatarUpdatedAt}
                        initials={friend.name.slice(0, 2).toUpperCase()}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-sm text-dark-on-surface truncate">
                          {friend.name}
                        </span>
                        <span className="font-mono text-mono-sm text-dark-secondary truncate">
                          @{friend.username}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={sent || friendBusyId === friend.id}
                      onClick={() => void addSuggestedFriend(friend)}
                      className="px-gutter-xs py-1 rounded font-label text-label-sm shrink-0 bg-dark-primary-container text-dark-on-primary-container clay-btn-primary disabled:opacity-50"
                    >
                      {sent ? 'Pending' : 'Add'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Trending Tags - tighter */}
        <div className="p-3 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Trending Topics
          </span>
          {trendingTopics.length === 0 ? (
            <p className="font-body text-body-xs text-dark-on-surface-variant">
              Trending topics appear as communities become active.
            </p>
          ) : (
            <div className="flex flex-wrap gap-gutter-xs">
              {trendingTopics.map((topic, idx) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => onNavigate('streams')}
                  className={`px-gutter-xs py-0.5 rounded-full bg-dark-surface-container-lowest clay-inset font-mono text-mono-sm hover:bg-dark-surface-container-high transition-colors ${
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
          )}
        </div>
      </MotionAside>
    </>
  );
};
