import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MusicTrack, UserSettings, WorkspaceScreen, ZoneItem } from '../types';
import { IMAGES } from '../data/mockData';
import { resolveCustomImage } from '../utils/imageLogic';
import { initialsForName } from '../utils/avatar';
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
  const isMusicRoute =
    activeScreen === 'music' ||
    activeScreen === 'music-discover' ||
    activeScreen === 'music-artist' ||
    activeScreen === 'music-album' ||
    activeScreen === 'music-library';
  const [musicOpen, setMusicOpen] = useState(isMusicRoute);

  React.useEffect(() => {
    if (isMusicRoute) setMusicOpen(true);
  }, [isMusicRoute]);

  const isZoneView = activeScreen === 'dashboard';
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
      className="h-full min-h-0 flex flex-col justify-between overflow-hidden rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs p-gutter-md relative transition-colors duration-200"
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
            className="w-full flex items-center justify-between gap-gutter-sm group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)] rounded-xl px-1 py-1 text-left transition-colors hover:bg-[var(--surface-hover)]"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] flex items-center justify-center shrink-0 transition-colors">
                <span className="text-[14px] font-bold leading-none" aria-hidden="true">
                  W
                </span>
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-headline text-[16px] font-bold text-[var(--ink)] tracking-tight leading-none whitespace-nowrap">
                  WryxHub
                </span>
                {(activeZone || activeScreen === 'dev-zone') && (
                  <span className="font-label text-[11px] text-[var(--ink-3)] leading-tight truncate mt-0.5">
                    {activeScreen === 'dev-zone' ? 'WryxOS' : activeZone?.name}
                  </span>
                )}
              </span>
            </span>
            <motion.span
              animate={{ rotate: zonesOpen ? 180 : 0 }}
              transition={silkTransition.fast}
              className="inline-flex items-center justify-center text-[var(--ink-3)] group-hover:text-[var(--ink)] shrink-0"
            >
              <Icon name="keyboard_arrow_down" size={16} />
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
                  className="font-label text-label-md uppercase tracking-wider text-[var(--text-secondary)]"
                >
                  Your Zones
                </h2>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={onOpenManageZones}
                  className="px-gutter-sm py-gutter-xs rounded-md bg-[var(--bg-surface)] border border-[var(--line-strong)] hover:bg-[var(--bg-hover)] text-[var(--accent-cobalt)] transition-colors duration-150"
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
                          ? 'bg-[var(--accent-lime)] text-[#0F172A] font-semibold'
                          : 'bg-[var(--bg-subtle)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded-full bg-[var(--accent-lime)] text-[#0F172A] inline-flex items-center justify-center shrink-0"
                      >
                        <Icon name={zone.icon} size={14} />
                      </span>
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
                      ? 'bg-[var(--accent-lime)] text-[#0F172A] font-semibold'
                      : 'bg-[var(--bg-subtle)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    name="desktop_windows"
                    size={18}
                    className={`shrink-0 ${activeScreen === 'dev-zone' ? 'text-[#0F172A]' : 'text-[var(--accent-cobalt)]'}`}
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
                  className="p-gutter-sm rounded-lg bg-[var(--bg-subtle)] border border-dashed border-[var(--accent-hover)] hover:bg-[var(--bg-hover)] text-[var(--accent-text)] flex items-center gap-gutter-xs text-left transition-colors duration-150"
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
          className="flex flex-col gap-1 pt-gutter-sm border-t border-[var(--line)]"
        >
          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('overview')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'overview'
                ? 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <Icon name="dashboard" size={18} />
            <span className="font-label text-label-lg">Overview</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('inbox')}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'inbox'
                ? 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Icon name="inbox" size={18} />
              <span className="font-label text-label-lg">Inbox</span>
            </span>
            {unreadInboxCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] font-semibold tabular-nums">
                <span className="font-label text-label-sm">{unreadInboxCount}</span>
              </span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('friends')}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'friends'
                ? 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Icon name="group" size={18} />
              <span className="font-label text-label-lg">Friends</span>
            </span>
            {friendRequestCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] font-semibold tabular-nums">
                <span className="font-label text-label-sm">{friendRequestCount}</span>
              </span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('discover')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'discover'
                ? 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <Icon name="explore" size={18} />
            <span className="font-label text-label-lg">Discover</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('party')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'party' || activeScreen === 'party-room'
                ? 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <Icon name="groups" size={18} />
            <span className="font-label text-label-lg">Parties</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('streams')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'streams' || activeScreen === 'replay-player'
                ? 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <Icon name="live_tv" size={18} />
            <span className="font-label text-label-lg">Streams &amp; Replays</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            aria-expanded={musicOpen}
            aria-controls="sidebar-music-submenu"
            onClick={() => {
              if (!isMusicRoute) {
                setMusicOpen(true);
                onSelectScreen('music');
              } else {
                setMusicOpen((prev) => !prev);
              }
            }}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'music'
                ? 'bg-[#A3E635] hover:bg-[#84CC16] text-[#0F172A] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2631] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon name="music_note" size={18} />
              <span className="font-label text-label-lg truncate">Music</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              {isMusicPlaying && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-text)]">
                  <Icon name="graphic_eq" size={12} />
                  <span className="font-label text-label-sm">Live</span>
                </span>
              )}
              <motion.span
                animate={{ rotate: musicOpen ? 0 : -90 }}
                transition={silkTransition.fast}
                className="inline-flex items-center justify-center"
              >
                <Icon name="keyboard_arrow_down" size={16} />
              </motion.span>
            </span>
          </motion.button>

          <AnimatePresence initial={false}>
            {musicOpen && (
              <motion.div
                id="sidebar-music-submenu"
                {...silk.accordion}
                className="overflow-hidden flex flex-col gap-0.5 pl-3.5 ml-3 border-l border-[var(--border-subtle)]"
              >
                <motion.button
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onSelectScreen('music-discover')}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors duration-150 ${
                    activeScreen === 'music-discover' ||
                    activeScreen === 'music-artist' ||
                    activeScreen === 'music-album'
                      ? 'bg-[#A3E635] text-[#0F172A] font-semibold'
                      : 'text-[var(--ink-2)] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2631] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon name="travel_explore" size={15} />
                  <span className="font-label text-label-sm">Discover Music</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onSelectScreen('music-library')}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors duration-150 ${
                    activeScreen === 'music-library'
                      ? 'bg-[#A3E635] text-[#0F172A] font-semibold'
                      : 'text-[var(--ink-2)] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2631] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon name="library_music" size={15} />
                  <span className="font-label text-label-sm">Liked &amp; Playlists</span>
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('settings')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors duration-150 ${
              activeScreen === 'settings'
                ? 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold'
                : 'text-[var(--ink-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-medium'
            }`}
          >
            <Icon name="settings" size={18} />
            <span className="font-label text-label-lg">Settings</span>
          </motion.button>
        </nav>
      </div>

      {/* Bottom Now Playing Mini-Bar & User Profile Card */}
      <div className="shrink-0 mt-gutter-xl pt-gutter-md border-t border-[var(--border-subtle)] flex flex-col gap-gutter-sm relative">
        <AnimatePresence>
          {activeTrack && activeScreen !== 'music' && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={silkTransition.fast}
              className="p-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() => onSelectScreen('music')}
                className="flex items-center gap-2 min-w-0 flex-1 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
              >
                <SafeImage
                  src={activeTrack.coverImage}
                  alt={activeTrack.title}
                  fallbackIcon="music_note"
                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-sm text-[var(--text-primary)] truncate leading-tight">
                    {activeTrack.title}
                  </span>
                  <span className="font-body text-body-xs text-[var(--accent-cobalt)] truncate leading-tight">
                    {isMusicPlaying ? 'Playing · Music' : activeTrack.artist}
                  </span>
                </div>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleMusicPlay}
                  aria-label={isMusicPlaying ? 'Pause mini player' : 'Play mini player'}
                  className="w-7 h-7 rounded-full bg-[var(--accent-lime)] hover:bg-[var(--accent-hover)] text-[#0F172A] flex items-center justify-center"
                >
                  <Icon name={isMusicPlaying ? 'pause' : 'play_arrow'} size={14} filled />
                </button>
                <button
                  type="button"
                  onClick={onNextMusicTrack}
                  aria-label="Next track mini player"
                  className="w-7 h-7 rounded-full bg-[var(--bg-surface)] border border-[var(--line-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center"
                >
                  <Icon name="skip_next" size={14} filled />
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
                className="absolute bottom-full mb-2 left-0 right-0 z-30 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-lg p-2 flex flex-col gap-1"
              >
                <span className="px-2.5 py-1 font-label text-label-xs uppercase tracking-wider text-[var(--text-secondary)]">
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
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left font-body text-body-sm transition-colors ${
                      userSettings.status === statusOption
                        ? 'bg-[var(--accent-lime)] text-[#0F172A] font-semibold'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span>{statusOption}</span>
                    {userSettings.status === statusOption && <Icon name="check" size={14} />}
                  </button>
                ))}
                <div className="border-t border-[var(--border-subtle)] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onSelectScreen('admin-overview');
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--accent-cobalt)] hover:bg-[var(--bg-hover)] text-left font-label text-label-sm"
                >
                  <Icon name="admin_panel_settings" size={16} />
                  <span>Open Admin Console</span>
                </button>
                <div className="border-t border-[var(--border-subtle)] my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    onSignOut();
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--error-text)] hover:bg-[var(--error-bg)] text-left font-label text-label-sm"
                >
                  <Icon name="logout" size={16} />
                  <span>Sign out</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="p-2.5 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onSelectScreen('settings')}
              className="flex items-center gap-2.5 min-w-0 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
            >
              <div className="relative shrink-0">
                {viewerUserId ? (
                  <UserAvatar
                    userId={viewerUserId}
                    name={userSettings.displayName}
                    avatarUrl={userSettings.avatarUrl}
                    className="w-9 h-9 rounded-full object-cover ring-2 ring-[var(--status-online-border)]"
                    fallbackClassName="w-9 h-9 rounded-full border border-[var(--status-online-border)] bg-[var(--status-online-soft)] text-[var(--status-online)] flex items-center justify-center font-bold text-[12px]"
                  />
                ) : (
                  <SafeImage
                    src={resolveCustomImage(userSettings.avatarUrl, IMAGES.avatarDefault)}
                    alt={userSettings.displayName}
                    fallbackText={initialsForName(userSettings.displayName)}
                    fallbackClassName="bg-[var(--status-online-soft)] text-[var(--status-online)] border border-[var(--status-online-border)] font-bold"
                    className="w-9 h-9 rounded-full object-cover ring-2 ring-[var(--status-online-border)]"
                  />
                )}
                <span
                  className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--surface-nested)] ${
                    userSettings.status.startsWith('Do Not')
                      ? 'bg-[var(--error-text)]'
                      : userSettings.status.startsWith('Away')
                      ? 'bg-warning'
                      : 'bg-[var(--status-online)]'
                  }`}
                  aria-label="Status indicator"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-[13px] font-semibold text-[var(--ink)] leading-tight truncate">
                  {userSettings.displayName}
                </span>
                <span className="inline-flex items-center gap-1 font-body text-[11px] truncate">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      userSettings.status.startsWith('Do Not')
                        ? 'bg-[var(--error-text)]'
                        : userSettings.status.startsWith('Away')
                        ? 'bg-warning'
                        : 'bg-[var(--status-online)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-[var(--ink-3)] truncate">
                    {activeScreen === 'video-call' ? 'In Call · Sharing' : userSettings.status}
                  </span>
                </span>
              </div>
            </button>
            <button
              type="button"
              aria-label="User profile options"
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--ink-3)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
            >
              <Icon name="more_horiz" size={16} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
