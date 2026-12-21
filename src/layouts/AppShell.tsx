import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { MusicTrack, UserSettings, WorkspaceScreen, ZoneItem } from '@/types';
import { Icon } from '@/components/Icon';
import { LeftSidebar } from '@/components/LeftSidebar';
import { AdminLeftSidebar } from '@/components/AdminLeftSidebar';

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
  return (
    // The shell owns the viewport: the window never scrolls, only the inner
    // panes do (message feed, member list, zone aside).
    <div className="h-screen max-h-screen w-full overflow-hidden flex flex-col lg:grid lg:grid-cols-[276px_1fr_320px] gap-gutter-md p-gutter-md items-stretch min-h-0">
      {/* Mobile Header Bar for Small Viewports — Click WryxHub logo/text to toggle Zones */}
      <div className="lg:hidden flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-lg py-gutter-sm">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onToggleMobileZones}
            aria-expanded={mobileZonesOpen}
            aria-controls="mobile-wryxhub-zones-panel"
            aria-label="WryxHub — Toggle zone options"
            className="inline-flex items-center gap-gutter-sm text-dark-on-surface rounded-xl pr-2 py-1 hover:bg-dark-surface-container/70 transition-colors"
          >
            <span className="w-8 h-8 rounded-md bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center clay-btn-primary shrink-0">
              <Icon name={isAdminScreen ? 'admin_panel_settings' : 'hub'} size={18} filled />
            </span>
            <span className="font-headline text-headline-md">WryxHub</span>
            <motion.span
              animate={{ rotate: mobileZonesOpen ? 180 : 0 }}
              transition={{ duration: 0.2 }}
              className="inline-flex text-dark-on-surface-variant"
            >
              <Icon name="keyboard_arrow_down" size={18} />
            </motion.span>
          </motion.button>
          <button
            type="button"
            onClick={onToggleMobileNav}
            aria-label="Toggle workspace navigation"
            className="px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container clay-pill text-dark-secondary font-label text-label-md flex items-center gap-gutter-xs"
          >
            <Icon name={mobileNavOpen ? 'close' : 'menu'} size={18} />
            <span>{mobileNavOpen ? 'Close' : 'Menu'}</span>
          </button>
        </div>

        <AnimatePresence initial={false}>
          {mobileZonesOpen && (
            <motion.section
              id="mobile-wryxhub-zones-panel"
              aria-label="Your Zones"
              initial={{ opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -6 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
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
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => onSelectZone(zone.id)}
                      className={`p-gutter-sm rounded-lg flex items-center gap-gutter-sm text-left transition-colors ${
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
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    onToggleMobileZones();
                    onOpenCreateZone();
                  }}
                  className="p-gutter-sm rounded-lg bg-dark-surface-container-lowest clay-inset border border-dashed border-dark-primary/45 text-dark-primary flex items-center gap-gutter-xs text-left"
                >
                  <Icon name="add_circle" size={16} className="shrink-0" />
                  <span className="font-label text-label-sm whitespace-nowrap">Create Zone</span>
                </button>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>

      {/* 1. LEFT SIDEBAR (Responsive Drawer on Mobile, Persistent on Desktop) */}
      <div className={`${mobileNavOpen ? 'block' : 'hidden'} lg:block min-h-0 overflow-hidden`}>
        {isAdminScreen ? (
          <AdminLeftSidebar
            activeScreen={activeScreen}
            openModCount={openModCount}
            membersCountLabel="14.8K"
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
        )}
      </div>

      {/* 2 & 3. CENTER WORKSPACE + RIGHT SIDEBAR PER SCREEN */}
      {children}
    </div>
  );
}
