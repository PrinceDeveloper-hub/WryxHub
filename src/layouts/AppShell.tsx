import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { MusicTrack, UserSettings, WorkspaceScreen, ZoneItem } from '@/types';
import { Icon } from '@/components/Icon';
import { LeftSidebar } from '@/components/LeftSidebar';
import { AdminLeftSidebar } from '@/components/AdminLeftSidebar';
import { silk, silkTransition } from '@/lib/motion';

interface AppShellProps {
  zones: ZoneItem[];
  activeZoneId: string;
  activeScreen: WorkspaceScreen;
  settings: UserSettings;
  activeTrack?: MusicTrack;
  isMusicPlaying: boolean;
  unreadInboxCount: number;
  friendRequestCount?: number;
  /** Convex `users` id of the viewer for the sidebar profile dock avatar. */
  viewerUserId?: string;
  isAdminScreen: boolean;
  openModCount: number;
  adminUsersCount?: number;
  mobileNavOpen: boolean;
  onToggleMobileNav: () => void;
  mobileZonesOpen: boolean;
  onToggleMobileZones: () => void;
  onSelectZone: (zoneId: string) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onOpenCreateZone: () => void;
  onOpenManageZones: () => void;
  onChangeStatus: (status: UserSettings['status']) => void;
  onSignOut: () => void;
  onToggleMusicPlay: () => void;
  onNextMusicTrack: () => void;
  children: React.ReactNode;
}

/**
 * Root layout of the signed-in app: the zone switcher, the sidebar and the
 * workspace grid. It stays mounted while the routed page inside `children`
 * changes, so the sidebar never re-mounts and the active link comes from the
 * current URL.
 */
export function AppShell({
  zones,
  activeZoneId,
  activeScreen,
  settings,
  activeTrack,
  isMusicPlaying,
  unreadInboxCount,
  friendRequestCount = 0,
  viewerUserId,
  isAdminScreen,
  openModCount,
  adminUsersCount = 0,
  mobileNavOpen,
  onToggleMobileNav,
  mobileZonesOpen,
  onToggleMobileZones,
  onSelectZone,
  onNavigate,
  onOpenCreateZone,
  onOpenManageZones,
  onChangeStatus,
  onSignOut,
  onToggleMusicPlay,
  onNextMusicTrack,
  children,
}: AppShellProps) {
  // Close mobile overlays on Escape for smooth keyboard & back-gesture ergonomics.
  useEffect(() => {
    if (!mobileNavOpen && !mobileZonesOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (mobileNavOpen) onToggleMobileNav();
      else if (mobileZonesOpen) onToggleMobileZones();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen, mobileZonesOpen, onToggleMobileNav, onToggleMobileZones]);

  const sidebarContent = isAdminScreen ? (
    <AdminLeftSidebar
      activeScreen={activeScreen}
      openModCount={openModCount}
      membersCountLabel={String(adminUsersCount)}
      userSettings={settings}
      zones={zones}
      activeZoneId={activeZoneId}
      onSelectZone={onSelectZone}
      onOpenCreateZone={onOpenCreateZone}
      onOpenManageZones={onOpenManageZones}
      onSelectScreen={onNavigate}
    />
  ) : (
    <LeftSidebar
      zones={zones}
      activeZoneId={activeZoneId}
      activeScreen={activeScreen}
      unreadInboxCount={unreadInboxCount}
      friendRequestCount={friendRequestCount}
      viewerUserId={viewerUserId}
      userSettings={settings}
      activeTrack={activeTrack}
      isMusicPlaying={isMusicPlaying}
      onToggleMusicPlay={onToggleMusicPlay}
      onNextMusicTrack={onNextMusicTrack}
      onSelectZone={onSelectZone}
      onSelectScreen={onNavigate}
      onOpenCreateZone={onOpenCreateZone}
      onOpenManageZones={onOpenManageZones}
      onChangeStatus={onChangeStatus}
      onSignOut={onSignOut}
    />
  );

  return (
    // Use dynamic viewport height (dvh) so mobile browser toolbars never clip
    // bottom composers or controls. Desktop keeps the exact 3-column grid;
    // mobile stacks panes inside a smooth scrollable wrapper and floats the nav
    // sidebar as a slide-over drawer.
    <div className="workspace-theme-scope h-dvh max-h-dvh w-full overflow-hidden flex flex-col lg:grid lg:grid-cols-[240px_1fr_280px] lg:grid-rows-[minmax(0,1fr)] gap-gutter-sm lg:gap-gutter-md p-gutter-sm lg:p-gutter-md items-stretch min-h-0 bg-[var(--bg)] text-[var(--ink)] transition-colors duration-200">
      {/* Mobile Header Bar for Small Viewports — Click WryxHub logo/text to toggle Zones */}
      <div className="lg:hidden shrink-0 flex flex-col gap-gutter-sm relative z-30">
        <div className="flex items-center justify-between gap-gutter-sm rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs px-gutter-md py-gutter-sm">
          <motion.button
            type="button"
            {...silk.press}
            onClick={onToggleMobileZones}
            aria-expanded={mobileZonesOpen}
            aria-controls="mobile-wryxhub-zones-panel"
            aria-label="WryxHub — Toggle zone options"
            className="inline-flex items-center gap-gutter-sm min-w-0 text-[var(--ink)] rounded-xl pr-2 py-1 hover:bg-[var(--surface-hover)] transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] flex items-center justify-center font-bold text-[13px] shrink-0">
              {isAdminScreen ? <Icon name="admin_panel_settings" size={16} filled /> : 'W'}
            </span>
            <span className="font-headline text-headline-md truncate">WryxHub</span>
            <motion.span
              animate={{ rotate: mobileZonesOpen ? 180 : 0 }}
              transition={silkTransition.fast}
              className="inline-flex text-[var(--ink-3)] shrink-0"
            >
              <Icon name="keyboard_arrow_down" size={18} />
            </motion.span>
          </motion.button>
          <motion.button
            type="button"
            {...silk.press}
            onClick={onToggleMobileNav}
            aria-expanded={mobileNavOpen}
            aria-label="Toggle workspace navigation"
            className="shrink-0 px-gutter-md py-gutter-xs min-h-[38px] rounded-xl bg-[var(--surface-nested)] border border-[var(--line-strong)] text-[var(--ink)] font-label text-label-md flex items-center gap-gutter-xs hover:bg-[var(--surface-hover)] transition-colors"
          >
            <Icon name={mobileNavOpen ? 'close' : 'menu'} size={18} />
            <span>{mobileNavOpen ? 'Close' : 'Menu'}</span>
          </motion.button>
        </div>

        <AnimatePresence initial={false}>
          {mobileZonesOpen && (
            <motion.section
              id="mobile-wryxhub-zones-panel"
              aria-label="Your Zones"
              {...silk.accordion}
              className="overflow-hidden rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                  Your Zones
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onToggleMobileZones();
                    onOpenManageZones();
                  }}
                  className="px-gutter-sm py-0.5 rounded-md bg-dark-surface-container-high clay-pill text-dark-secondary font-label text-label-sm"
                >
                  Manage
                </button>
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm">
                {zones.map((zone) => {
                  const isActive = zone.id === activeZoneId;
                  return (
                    <motion.button
                      key={zone.id}
                      type="button"
                      {...silk.press}
                      onClick={() => onSelectZone(zone.id)}
                      className={`p-gutter-sm min-h-[40px] rounded-lg flex items-center gap-gutter-sm text-left transition-colors ${
                        isActive
                          ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                          : 'bg-dark-surface-container clay-pill text-dark-on-surface'
                      }`}
                    >
                      <Icon
                        name={zone.icon}
                        size={16}
                        className={`shrink-0 ${isActive ? '' : zone.iconColorClass}`}
                      />
                      <span className="font-label text-label-md truncate">{zone.name}</span>
                    </motion.button>
                  );
                })}
                <motion.button
                  type="button"
                  {...silk.press}
                  onClick={() => {
                    onToggleMobileZones();
                    onOpenCreateZone();
                  }}
                  className="p-gutter-sm min-h-[40px] rounded-lg bg-dark-surface-container-lowest clay-inset border border-dashed border-dark-primary/45 text-dark-primary flex items-center gap-gutter-xs text-left"
                >
                  <Icon name="add_circle" size={16} className="shrink-0" />
                  <span className="font-label text-label-sm whitespace-nowrap">Create Zone</span>
                </motion.button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>

      {/* 1A. DESKTOP LEFT SIDEBAR (Persistent on lg+) */}
      <div className="hidden lg:block min-h-0 overflow-hidden">{sidebarContent}</div>

      {/* 1B. MOBILE SLIDE-OVER NAVIGATION DRAWER */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Workspace navigation">
            <motion.div
              {...silk.backdrop}
              onClick={onToggleMobileNav}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              {...silk.drawerLeft}
              className="relative z-10 h-full w-[min(300px,86vw)] p-gutter-sm flex flex-col min-h-0"
            >
              {sidebarContent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 2 & 3. CENTER WORKSPACE + RIGHT SIDEBAR PER SCREEN
          `lg:contents` removes this wrapper on desktop so views stay direct
          children of the 3-column grid; on mobile Inbox locks to the dynamic
          viewport so only the message thread scrolls above the keyboard. */}
      <div
        className={`flex-1 min-h-0 flex flex-col lg:contents ${
          activeScreen === 'inbox'
            ? 'overflow-hidden gap-gutter-sm'
            : 'overflow-y-auto overflow-x-hidden overscroll-contain gap-gutter-md'
        }`}
      >
        {children}
      </div>
    </div>
  );
}
