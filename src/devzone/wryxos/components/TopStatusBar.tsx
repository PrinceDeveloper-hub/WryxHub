import { USER_AVATAR } from '../data/initialData';
import { AppId, IconColorConfig, ThemeMode } from '../types/os';
import { resolveIconColor } from '../utils/osLogic';

interface TopStatusBarProps {
  theme: ThemeMode;
  iconColors: IconColorConfig;
  activeAppLabel: string;
  timeStr: string;
  wifi: boolean;
  bluetooth: boolean;
  airplane: boolean;
  volume: number;
  hasUnreadNotifs: boolean;
  onToggleLauncher: () => void;
  onToggleControlCenter: () => void;
  onToggleNotifications: () => void;
  onToggleCyber: () => void;
  onCycleTheme: () => void;
  onOpenApp: (appId: AppId) => void;
  onShowDesktop: () => void;
  onOpenLock: () => void;
}

export function TopStatusBar({
  theme,
  iconColors,
  activeAppLabel,
  timeStr,
  wifi,
  bluetooth,
  airplane,
  volume,
  hasUnreadNotifs,
  onToggleLauncher,
  onToggleControlCenter,
  onToggleNotifications,
  onToggleCyber,
  onCycleTheme,
  onOpenApp,
  onShowDesktop,
  onOpenLock,
}: TopStatusBarProps) {
  const themeIcon =
    theme === 'dark' ? 'dark_mode' : theme === 'cyber' ? 'shield_lock' : 'light_mode';
  const brandIconColor = resolveIconColor(iconColors);

  return (
    <header
      id="top-status-bar"
      className="relative z-40 h-9 px-gutter-md flex items-center justify-between wryxos-glass bg-light-surface-container-lowest/75 dark:bg-dark-surface-container-low/85 border-b border-light-outline-variant/50 dark:border-dark-outline-variant/60 shrink-0"
    >
      {/* Left: Logo, App Menu */}
      <div className="flex items-center gap-gutter-sm min-w-0">
        <button
          id="btn-launcher"
          type="button"
          aria-label="Open WryxOS Launcher"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLauncher();
          }}
          className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-DEFAULT hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              brandIconColor ? '' : 'text-light-primary dark:text-dark-primary'
            }`}
            style={{
              fontVariationSettings: "'FILL' 1",
              ...(brandIconColor ? { color: brandIconColor } : {}),
            }}
          >
            blur_on
          </span>
          <span className="font-headline text-label-lg font-bold tracking-tight whitespace-nowrap">
            WRYXOS
          </span>
        </button>

        <span className="h-3.5 w-px bg-light-outline-variant dark:bg-dark-outline-variant hidden sm:inline-block shrink-0" />

        <button
          id="active-app-label"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleLauncher();
          }}
          className="px-gutter-sm py-gutter-xs rounded-DEFAULT font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors whitespace-nowrap truncate max-w-[160px]"
        >
          {activeAppLabel}
        </button>

        <nav
          className="hidden md:flex items-center gap-gutter-xs text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant"
          aria-label="Application menu"
        >
          <button
            type="button"
            onClick={() => onOpenApp('terminal')}
            className="px-gutter-sm py-gutter-xs rounded-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface whitespace-nowrap shrink-0"
          >
            Shell
          </button>
          <button
            type="button"
            onClick={onShowDesktop}
            className="px-gutter-sm py-gutter-xs rounded-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface whitespace-nowrap shrink-0"
          >
            Desktop
          </button>
          <button
            type="button"
            onClick={() => onOpenApp('cyber')}
            className="px-gutter-sm py-gutter-xs rounded-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface whitespace-nowrap shrink-0"
          >
            Security
          </button>
          <button
            type="button"
            onClick={() => onOpenApp('settings')}
            className="px-gutter-sm py-gutter-xs rounded-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface whitespace-nowrap shrink-0"
          >
            System
          </button>
        </nav>
      </div>

      {/* Right: Cyber Toggle, Status Icons, Clock, User */}
      <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0">
        <button
          id="btn-cyber-pill"
          type="button"
          onClick={onToggleCyber}
          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full border transition-colors duration-state-change whitespace-nowrap shrink-0 ${
            theme === 'cyber'
              ? 'bg-cyber-neon/15 border-cyber-neon text-cyber-neon'
              : 'bg-light-surface-container dark:bg-dark-surface-container-high border-light-outline-variant/60 dark:border-dark-outline-variant/60 hover:border-light-primary dark:hover:border-cyber-neon text-light-on-surface dark:text-dark-on-surface'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-cyber-neon" />
          <span className="font-mono text-mono-sm">
            {theme === 'cyber' ? 'CYBER ON' : 'CYBER'}
          </span>
        </button>

        <button
          id="btn-theme-cycle"
          type="button"
          aria-label="Switch theme"
          title={`Theme: ${theme}`}
          onClick={onCycleTheme}
          className="p-1.5 rounded-DEFAULT hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
        >
          <span className="material-symbols-outlined text-[17px]">{themeIcon}</span>
        </button>

        <div className="hidden sm:flex items-center gap-gutter-sm px-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
          <span
            className="material-symbols-outlined text-[17px]"
            title={airplane ? 'Airplane Mode On' : wifi ? 'Wi-Fi: WryxOSNet-5G' : 'Wi-Fi: Off'}
          >
            {airplane ? 'airplanemode_active' : wifi ? 'wifi' : 'wifi_off'}
          </span>
          <span
            className="material-symbols-outlined text-[17px]"
            title={bluetooth ? 'Bluetooth: Active' : 'Bluetooth: Off'}
          >
            {bluetooth ? 'bluetooth' : 'bluetooth_disabled'}
          </span>
          <span className="material-symbols-outlined text-[17px]" title={`Volume: ${volume}%`}>
            {volume === 0 ? 'volume_off' : volume < 45 ? 'volume_down' : 'volume_up'}
          </span>
          <span
            className="inline-flex items-center gap-1 font-mono text-mono-sm tabular-nums"
            title="Battery 94%"
          >
            <span className="material-symbols-outlined text-[17px]">battery_5_bar</span>
            <span>94%</span>
          </span>
        </div>

        <button
          id="btn-control-center"
          type="button"
          aria-label="Open Control Center"
          onClick={(e) => {
            e.stopPropagation();
            onToggleControlCenter();
          }}
          className="p-1.5 rounded-DEFAULT hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface"
        >
          <span className="material-symbols-outlined text-[18px]">tune</span>
        </button>

        <button
          id="btn-notifications"
          type="button"
          aria-label="Open Notifications"
          onClick={(e) => {
            e.stopPropagation();
            onToggleNotifications();
          }}
          className="relative p-1.5 rounded-DEFAULT hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface"
        >
          <span className="material-symbols-outlined text-[18px]">notifications</span>
          {hasUnreadNotifs && (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-light-secondary dark:bg-cyber-neon" />
          )}
        </button>

        <button
          id="btn-clock"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleNotifications();
          }}
          className="px-gutter-sm py-gutter-xs rounded-DEFAULT hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high font-mono text-mono-sm tabular-nums text-light-on-surface dark:text-dark-on-surface whitespace-nowrap"
        >
          {timeStr}
        </button>

        <button
          id="btn-profile-top"
          type="button"
          aria-label="Lock Screen / User Profile"
          title="Alex Mercer — Lock WryxOS"
          onClick={onOpenLock}
          className="w-6 h-6 rounded-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant shrink-0 bg-light-surface-container dark:bg-dark-surface-container-high"
        >
          <img
            src={USER_AVATAR}
            alt="Alex Mercer"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </button>
      </div>
    </header>
  );
}
