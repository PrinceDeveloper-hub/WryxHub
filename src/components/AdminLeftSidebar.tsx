import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { UserSettings, WorkspaceScreen, ZoneItem } from '../types';
import { IMAGES } from '../data/mockData';
import { resolveCustomImage } from '../utils/imageLogic';
import { Icon } from './Icon';
import { SafeImage } from './SafeImage';
import { silk, silkTransition } from '@/lib/motion';

interface AdminLeftSidebarProps {
  activeScreen: WorkspaceScreen;
  openModCount: number;
  membersCountLabel?: string;
  userSettings: UserSettings;
  zones: ZoneItem[];
  activeZoneId: string;
  onSelectZone: (zoneId: string) => void;
  onOpenCreateZone: () => void;
  onOpenManageZones: () => void;
  onSelectScreen: (screen: WorkspaceScreen) => void;
}

export const AdminLeftSidebar: React.FC<AdminLeftSidebarProps> = ({
  activeScreen,
  openModCount,
  membersCountLabel = '0',
  userSettings,
  zones,
  activeZoneId,
  onSelectZone,
  onOpenCreateZone,
  onOpenManageZones,
  onSelectScreen,
}) => {
  const [zonesOpen, setZonesOpen] = useState(false);

  React.useEffect(() => {
    if (!zonesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZonesOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zonesOpen]);

  return (
    <aside
      aria-label="Admin console navigation"
      className="h-full min-h-0 flex flex-col justify-between overflow-hidden rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md lg:p-gutter-lg"
    >
      <div className="flex-1 min-h-0 flex flex-col gap-gutter-lg overflow-y-auto overscroll-contain">
        {/* Brand & Admin Badge — Click WryxHub text or logo to reveal Zones */}
        <div className="flex items-center justify-between gap-gutter-sm">
          <motion.button
            type="button"
            {...silk.hover}
            {...silk.press}
            onClick={() => setZonesOpen((prev) => !prev)}
            aria-expanded={zonesOpen}
            aria-controls="admin-wryxhub-zones-panel"
            aria-label="WryxHub — Toggle zone options"
            className="flex items-center gap-gutter-sm rounded-xl pr-1.5 py-1 hover:bg-dark-surface-container/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
          >
            <span className="w-9 h-9 rounded-md bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center clay-btn-primary shrink-0">
              <Icon name="admin_panel_settings" size={20} filled />
            </span>
            <span className="font-headline text-headline-md text-dark-on-surface tracking-tight whitespace-nowrap">
              WryxHub
            </span>
            <motion.span
              animate={{ rotate: zonesOpen ? 180 : 0 }}
              transition={silkTransition.fast}
              className="inline-flex text-dark-on-surface-variant"
            >
              <Icon name="keyboard_arrow_down" size={18} />
            </motion.span>
          </motion.button>
          <span className="px-gutter-sm py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container shrink-0">
            <span className="font-label text-label-sm">ADMIN</span>
          </span>
        </div>

        {/* Click-to-reveal Zones Panel inside Admin Console */}
        <AnimatePresence initial={false}>
          {zonesOpen && (
            <motion.section
              id="admin-wryxhub-zones-panel"
              aria-label="Switch to workspace zone"
              {...silk.accordion}
              className="shrink-0 overflow-hidden flex flex-col gap-gutter-sm pb-gutter-sm border-b border-dark-outline-variant/50"
            >
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                  Your Zones
                </span>
                <button
                  type="button"
                  onClick={onOpenManageZones}
                  className="px-gutter-sm py-0.5 rounded-md bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-surface-container-highest transition-colors duration-150 font-label text-label-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60"
                >
                  Manage
                </button>
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm">
                {zones.map((zone) => (
                  <motion.button
                    key={zone.id}
                    type="button"
                    {...silk.hover}
                    {...silk.press}
                    onClick={() => {
                      setZonesOpen(false);
                      onSelectZone(zone.id);
                    }}
                    className={`p-gutter-sm rounded-lg flex items-center gap-gutter-sm text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-secondary/60 ${
                      zone.id === activeZoneId
                        ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                        : 'bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface'
                    }`}
                  >
                    <Icon
                      name={zone.icon}
                      size={16}
                      className={`shrink-0 ${zone.id === activeZoneId ? '' : zone.iconColorClass}`}
                    />
                    <span className="font-label text-label-sm truncate">{zone.name}</span>
                  </motion.button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setZonesOpen(false);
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

        {/* Admin Navigation */}
        <nav aria-label="Admin sections" className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant px-gutter-md pb-gutter-xs">
            Control Plane
          </span>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('admin-overview')}
            className={`flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-left transition-colors ${
              activeScreen === 'admin-overview'
                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <Icon name="monitoring" size={20} />
            <span className="font-label text-label-lg">Admin Overview</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('admin-users')}
            className={`flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-left transition-colors ${
              activeScreen === 'admin-users'
                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <span className="flex items-center gap-gutter-md">
              <Icon name="manage_accounts" size={20} />
              <span className="font-label text-label-lg">Users &amp; Roles</span>
            </span>
            <span
              className={`font-mono text-mono-sm tabular-nums ${
                activeScreen === 'admin-users' ? '' : 'text-dark-secondary'
              }`}
            >
              {membersCountLabel}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('admin-moderation')}
            className={`flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-left transition-colors ${
              activeScreen === 'admin-moderation'
                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <span className="flex items-center gap-gutter-md">
              <Icon name="shield" size={20} />
              <span className="font-label text-label-lg">Zones &amp; Mod</span>
            </span>
            {openModCount > 0 && (
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-error-container text-dark-on-error-container tabular-nums">
                <span className="font-label text-label-sm">{openModCount}</span>
              </span>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ x: 2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('admin-streams')}
            className={`flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg text-left transition-colors ${
              activeScreen === 'admin-streams'
                ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface'
            }`}
          >
            <Icon name="dns" size={20} />
            <span className="font-label text-label-lg">Streams &amp; Logs</span>
          </motion.button>
        </nav>

        {/* Quick Jump */}
        <div className="pt-gutter-sm border-t border-dark-outline-variant/50 flex flex-col gap-gutter-xs">
          <motion.button
            type="button"
            whileHover={{ x: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onSelectScreen('dashboard')}
            className="flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:bg-dark-surface-container-high transition-colors"
          >
            <Icon name="arrow_back" size={18} />
            <span className="font-label text-label-md">Back to Workspace</span>
          </motion.button>
        </div>
      </div>

      {/* Super Admin Profile Card */}
      <div className="mt-gutter-xl pt-gutter-md border-t border-dark-outline-variant/50">
        <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="relative shrink-0">
              <SafeImage
                src={resolveCustomImage(userSettings.avatarUrl, IMAGES.avatarDefault)}
                alt={userSettings.displayName}
                fallbackText={
                  userSettings.displayName
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? '')
                    .join('') || 'U'
                }
                className="w-10 h-10 rounded-full object-cover ring-2 ring-dark-secondary/70"
              />
              <span
                className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-online ring-2 ring-dark-surface-container"
                aria-label="Online"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-lg text-dark-on-surface leading-tight truncate">
                {userSettings.displayName}
              </span>
              <span className="font-body text-body-sm text-dark-secondary">Super Admin</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Admin profile settings"
            onClick={() => onSelectScreen('settings')}
            className="w-8 h-8 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:bg-dark-surface-container-high shrink-0"
          >
            <Icon name="more_vert" size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
};
