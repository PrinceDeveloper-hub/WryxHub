import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MusicTrack, UserSettings, WorkspaceScreen, ZoneItem } from '../types';
import { IMAGES } from '../data/mockData';
import { resolveCustomImage } from '../utils/imageLogic';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';
import { UserAvatar } from './UserAvatar';
import { silk, silkTransition } from '@/lib/motion';

interface LeftSidebarProps {
  zones: ZoneItem[];
  activeZoneId: string;
  activeScreen: WorkspaceScreen;
  unreadInboxCount: number;
  friendRequestCount?: number;
  userSettings: UserSettings;
  /** Convex `users` id of the signed-in viewer, for synced profile pictures. */
  viewerUserId?: string;
  activeTrack?: MusicTrack;
  isMusicPlaying?: boolean;
  onToggleMusicPlay?: () => void;
  onNextMusicTrack?: () => void;
  onSelectZone: (zoneId: string) => void;
  onSelectScreen: (screen: WorkspaceScreen) => void;
  onOpenCreateZone: () => void;
  onOpenManageZones: () => void;
  onChangeStatus: (status: UserSettings['status']) => void;
  /** Clear the auth session and return to the sign-in screen. */
  onSignOut: () => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  zones,
  activeZoneId,
  activeScreen,
  unreadInboxCount,
  friendRequestCount = 0,
  userSettings,
  viewerUserId,
  activeTrack,
  isMusicPlaying = false,
  onToggleMusicPlay,
  onNextMusicTrack,
  onSelectZone,
  onSelectScreen,
  onOpenCreateZone,
  onOpenManageZones,
  onChangeStatus,
  onSignOut,
}) => {
  const [zonesOpen, setZonesOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const isZoneView = activeScreen === 'dashboard';
  const isMusicSection =
    activeScreen === 'music' ||
    activeScreen === 'music-discover' ||
    activeScreen === 'music-artist' ||
    activeScreen === 'music-album' ||
    activeScreen === 'music-library';
  const activeZone = zones.find((z) => z.id === activeZoneId) || zones[0];

  // Dev is the WryxOS launcher, not a chat zone. Keep it out of the chat list
  // so quitting the OS always lands on a real chat zone (General).
  const isDevZone = (zone: ZoneItem) =>
    zone.id === 'dev' ||
    zone.slug === 'dev' ||
    zone.name.trim().toLowerCase() === 'dev';
  const chatZones = zones.filter((zone) => !isDevZone(zone));

  React.useEffect(() => {
    if (!zonesOpen && !profileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (profileMenuOpen) setProfileMenuOpen(false);
      else if (zonesOpen) setZonesOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zonesOpen, profileMenuOpen]);

  return (
    <aside
      aria-label="Primary workspace navigation"
      className="h-full min-h-0 flex flex-col justify-between overflow-hidden rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md relative"
    >
      <div className="flex-1 min-h-0 flex flex-col gap-gutter-md overflow-y-auto overscroll-contain">
        {/* WryxHub Logo & Text — Clicking reveals Zone Options */}
        <div className="flex items-center justify-between gap-gutter-sm">
          <motion.button
            type="button"
            {...silk.hover}
            {...silk.press}
            onClick={() => setZonesOpen((prev) => !prev)}
            aria-expanded={zonesOpen}
            aria-controls="wryxhub-zones-panel"
            aria-label="WryxHub — Toggle zone options"
            title="Click WryxHub to show or hide your zones"
            className="flex items-center gap-gutter-sm group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60 rounded-xl pr-2.5 py-1 text-left transition-colors hover:bg-dark-surface-container/80"
          >
            <span className="w-9 h-9 rounded-md bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center clay-btn-primary shrink-0">
              <Icon name="hub" size={20} filled />
            </span>
            <span className="flex flex-col min-w-0">
              <span className="font-headline text-headline-md text-dark-on-surface tracking-tight leading-none whitespace-nowrap">
                WryxHub
              </span>
              {(activeZone || activeScreen === 'dev-zone') && (
                <span className="font-label text-label-sm text-dark-secondary/90 leading-tight truncate mt-0.5">
                  {activeScreen === 'dev-zone' ? 'WryxOS' : activeZone?.name}
                </span>
              )}
            </span>
            <motion.span
              animate={{ rotate: zonesOpen ? 180 : 0 }}
              transition={silkTransition.fast}
              className="inline-flex items-center justify-center text-dark-on-surface-variant group-hover:text-dark-secondary"
            >
              <Icon name="keyboard_arrow_down" size={18} />
            </motion.span>
          </motion.button>
        </div>

        {/* Animated Zones Panel — Appears when clicking WryxHub logo or text */}
        <AnimatePresence initial={false}>
          {zonesOpen && (
            // The panel must keep its content height so the sidebar column
            // scrolls instead of clipping this overflow-hidden grid.
            <motion.section
              id="wryxhub-zones-panel"
              aria-labelledby="zones-heading"
              {...silk.accordion}
              className="shrink-0 overflow-hidden flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between pt-gutter-xs">
                <h2
                  id="zones-heading"
                  className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant"
                >
                  Your Zones
                </h2>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onOpenManageZones}
                  className="px-gutter-sm py-gutter-xs rounded-md bg-dark-surface-container-high clay-pill hover:bg-dark-surface-container-highest text-dark-secondary transition-colors duration-150"
                >
                  <span className="font-label text-label-sm">Manage</span>
                </motion.button>
              </div>

              <div className="grid grid-cols-2 gap-gutter-xs">
                {chatZones.map((zone, idx) => {
                  const isActive =
                    zone.id === activeZoneId &&
                    (isZoneView || activeScreen === 'video-call');
                  return (
                    <motion.button
                      key={zone.id}
                      type="button"
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ ...silkTransition.fast, delay: idx * 0.02 }}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => onSelectZone(zone.id)}
                      className={`px-gutter-sm py-1.5 rounded-lg flex items-center gap-gutter-sm text-left transition-colors duration-150 ${
                        isActive
                          ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                          : 'bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface'
                      }`}
                    >
                      <Icon
                        name={zone.icon}
                        size={18}
                        className={`shrink-0 ${isActive ? '' : zone.iconColorClass}`}
                      />
                      <span className="font-label text-label-md truncate">{zone.name}</span>
                    </motion.button>
                  );
                })}

                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ ...silkTransition.fast, delay: chatZones.length * 0.02 }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onSelectScreen('dev-zone')}
                  className={`px-gutter-sm py-1.5 rounded-lg flex items-center gap-gutter-sm text-left transition-colors duration-150 ${
                    activeScreen === 'dev-zone'
                      ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                      : 'bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface'
                  }`}
                >
                  <Icon
                    name="desktop_windows"
                    size={18}
                    className="shrink-0 text-dark-secondary"
                  />
                  <span className="font-label text-label-md truncate">WryxOS</span>
                </motion.button>

                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ ...silkTransition.fast, delay: (chatZones.length + 1) * 0.02 }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onOpenCreateZone}
                  className="p-gutter-sm rounded-lg bg-dark-surface-container-lowest clay-inset border border-dashed border-dark-primary/45 hover:bg-dark-surface-container-high text-dark-primary flex items-center gap-gutter-xs text-left transition-colors duration-150"
                >
                  <Icon name="add_circle" size={18} className="shrink-0" />
                  <span className="font-label text-label-sm whitespace-nowrap">Create Zone</span>
                </motion.button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Vertical Navigation */}
        <nav
          aria-label="Workspace views"
          className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-dark-outline-variant/50"
        >
          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('overview')}
            className={`flex items-center gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'overview'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <Icon
              name="dashboard"
              size={20}
              className={activeScreen === 'overview' ? 'text-dark-secondary' : ''}
            />
            <span className="font-label text-label-lg">Overview</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('inbox')}
            className={`flex items-center justify-between gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'inbox'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <span className="flex items-center gap-gutter-md">
              <Icon
                name="inbox"
                size={20}
                className={activeScreen === 'inbox' ? 'text-dark-secondary' : ''}
              />
              <span className="font-label text-label-lg">Inbox</span>
            </span>
            {unreadInboxCount > 0 && (
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary tabular-nums">
                <span className="font-label text-label-sm">{unreadInboxCount}</span>
              </span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('friends')}
            className={`flex items-center justify-between gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'friends'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <span className="flex items-center gap-gutter-md">
              <Icon
                name="person_add"
                size={20}
                className={activeScreen === 'friends' ? 'text-dark-secondary' : ''}
              />
              <span className="font-label text-label-lg">Friends</span>
            </span>
            {friendRequestCount > 0 && (
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary tabular-nums">
                <span className="font-label text-label-sm">{friendRequestCount}</span>
              </span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('discover')}
            className={`flex items-center gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'discover'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <Icon
              name="explore"
              size={20}
              className={activeScreen === 'discover' ? 'text-dark-secondary' : ''}
            />
            <span className="font-label text-label-lg">Discover</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('party')}
            className={`flex items-center gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'party' || activeScreen === 'party-room'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <Icon
              name="groups"
              size={20}
              className={activeScreen === 'party' || activeScreen === 'party-room' ? 'text-dark-secondary' : ''}
            />
            <span className="font-label text-label-lg">Parties</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('streams')}
            className={`flex items-center gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'streams' || activeScreen === 'replay-player'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <Icon
              name="live_tv"
              size={20}
              className={
                activeScreen === 'streams' || activeScreen === 'replay-player'
                  ? 'text-dark-secondary'
                  : ''
              }
            />
            <span className="font-label text-label-lg">Streams & Replays</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('music')}
            className={`flex items-center justify-between gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'music'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <span className="flex items-center gap-gutter-md">
              <Icon
                name="music_note"
                size={20}
                className={isMusicSection || isMusicPlaying ? 'text-dark-secondary' : ''}
              />
              <span className="font-label text-label-lg">Music</span>
            </span>
            {isMusicPlaying && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container">
                <Icon name="graphic_eq" size={13} />
                <span className="font-label text-label-sm">Live</span>
              </span>
            )}
          </motion.button>

          <div className="flex flex-col gap-1 pl-4 ml-2 border-l border-dark-outline-variant/40">
            <motion.button
              type="button"
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onSelectScreen('music-discover')}
              className={`flex items-center gap-2 px-gutter-md py-1 rounded-lg text-left transition-colors duration-150 ${
                activeScreen === 'music-discover' ||
                activeScreen === 'music-artist' ||
                activeScreen === 'music-album'
                  ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                  : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
              }`}
            >
              <Icon
                name="travel_explore"
                size={16}
                className={
                  activeScreen === 'music-discover' ||
                  activeScreen === 'music-artist' ||
                  activeScreen === 'music-album'
                    ? 'text-dark-secondary'
                    : ''
                }
              />
              <span className="font-label text-label-sm">Discover Music</span>
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onSelectScreen('music-library')}
              className={`flex items-center gap-2 px-gutter-md py-1 rounded-lg text-left transition-colors duration-150 ${
                activeScreen === 'music-library'
                  ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                  : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
              }`}
            >
              <Icon
                name="library_music"
                size={16}
                className={activeScreen === 'music-library' ? 'text-dark-secondary' : ''}
              />
              <span className="font-label text-label-sm">Liked &amp; Playlists</span>
            </motion.button>
          </div>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('settings')}
            className={`flex items-center gap-gutter-md px-gutter-md py-1.5 rounded-lg text-left transition-colors duration-150 ${
              activeScreen === 'settings'
                ? 'bg-dark-surface-container text-dark-on-surface clay-pill'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <Icon
              name="settings"
              size={20}
              className={activeScreen === 'settings' ? 'text-dark-secondary' : ''}
            />
            <span className="font-label text-label-lg">Settings</span>
          </motion.button>
        </nav>
      </div>

      {/* Bottom Now Playing Mini-Bar & User Profile Card */}
      <div className="shrink-0 mt-gutter-xl pt-gutter-md border-t border-dark-outline-variant/50 flex flex-col gap-gutter-sm relative">
        <AnimatePresence>
          {activeTrack && activeScreen !== 'music' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={silkTransition.fast}
              className="p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset flex items-center justify-between gap-gutter-xs border border-dark-secondary/25"
            >
              <button
                type="button"
                onClick={() => onSelectScreen('music')}
                className="flex items-center gap-gutter-xs min-w-0 flex-1 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
              >
                <SafeImage
                  src={activeTrack.coverImage}
                  alt={activeTrack.title}
                  fallbackIcon="music_note"
                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-sm text-dark-on-surface truncate leading-tight">
                    {activeTrack.title}
                  </span>
                  <span className="font-body text-body-xs text-dark-secondary truncate leading-tight">
                    {isMusicPlaying ? 'Playing · Music' : activeTrack.artist}
                  </span>
                </div>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleMusicPlay}
                  aria-label={isMusicPlaying ? 'Pause mini player' : 'Play mini player'}
                  className="w-7 h-7 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
                >
                  <Icon name={isMusicPlaying ? 'pause' : 'play_arrow'} size={15} filled />
                </button>
                <button
                  type="button"
                  onClick={onNextMusicTrack}
                  aria-label="Next track mini player"
                  className="w-7 h-7 rounded-lg bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
                >
                  <Icon name="skip_next" size={15} filled />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="relative">
          <AnimatePresence>
            {profileMenuOpen && (
              <motion.div
                {...silk.popoverUp}
                className="absolute bottom-full mb-2 left-0 right-0 z-30 rounded-2xl bg-dark-surface-container clay-panel p-gutter-sm flex flex-col gap-gutter-xs"
              >
                <span className="px-gutter-sm py-1 font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Presence Status
                </span>
                {(
                  [
                    'Online · Ready',
                    'In Call · Sharing',
                    'Away · AFK',
                    'Do Not Disturb',
                  ] as UserSettings['status'][]
                ).map((statusOption) => (
                  <button
                    key={statusOption}
                    type="button"
                    onClick={() => {
                      onChangeStatus(statusOption);
                      setProfileMenuOpen(false);
                    }}
                    className={`flex items-center justify-between px-gutter-sm py-1.5 rounded-lg text-left font-body text-body-sm transition-colors ${
                      userSettings.status === statusOption
                        ? 'bg-dark-primary-container text-dark-on-primary-container'
                        : 'text-dark-on-surface hover:bg-dark-surface-container-high'
                    }`}
                  >
                    <span>{statusOption}</span>
                    {userSettings.status === statusOption && <Icon name="check" size={14} />}
                  </button>
                ))}
                <div className="border-t border-dark-outline-variant/40 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onSelectScreen('admin-overview');
                  }}
                  className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg text-dark-secondary hover:bg-dark-surface-container-high text-left font-label text-label-sm"
                >
                  <Icon name="admin_panel_settings" size={16} />
                  <span>Open Admin Console</span>
                </button>
                <div className="border-t border-dark-outline-variant/40 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onSignOut();
                  }}
                  className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg text-dark-error hover:bg-dark-surface-container-high text-left font-label text-label-sm"
                >
                  <Icon name="logout" size={16} />
                  <span>Sign out</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
            <button
              type="button"
              onClick={() => onSelectScreen('settings')}
              className="flex items-center gap-gutter-sm min-w-0 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
            >
              <div className="relative shrink-0">
                {viewerUserId ? (
                  // Shared avatar component: live profile picture with a
                  // styled-initials fallback, same renderer as friends/chat.
                  <UserAvatar
                    userId={viewerUserId}
                    name={userSettings.displayName}
                    avatarUrl={userSettings.avatarUrl}
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-dark-primary/60"
                    fallbackClassName="w-10 h-10 rounded-full ring-2 ring-dark-primary/60 bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center font-headline"
                  />
                ) : (
                  <SafeImage
                    src={resolveCustomImage(userSettings.avatarUrl, IMAGES.avatarDefault)}
                    alt={userSettings.displayName}
                    fallbackText="TK"
                    className="w-10 h-10 rounded-full object-cover ring-2 ring-dark-primary/60"
                  />
                )}
                <span
                  className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-dark-surface-container ${
                    userSettings.status.startsWith('Do Not')
                      ? 'bg-dark-error'
                      : userSettings.status.startsWith('Away')
                      ? 'bg-warning'
                      : 'bg-online'
                  }`}
                  aria-label="Status indicator"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-lg text-dark-on-surface leading-tight truncate">
                  {userSettings.displayName}
                </span>
                <span className="font-body text-body-sm text-dark-tertiary truncate">
                  {activeScreen === 'video-call' ? 'In Call · Sharing' : userSettings.status}
                </span>
              </div>
            </button>
            <button
              type="button"
              aria-label="User profile options"
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              className="w-8 h-8 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
            >
              <Icon name="more_vert" size={18} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
