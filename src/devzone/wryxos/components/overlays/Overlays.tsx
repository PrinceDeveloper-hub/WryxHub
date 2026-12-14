import { useEffect, useRef, useState } from 'react';
import { APPS, USER_AVATAR } from '../../data/initialData';
import {
  AppCategory,
  AppId,
  ContextMenuState,
  FileItem,
  IconColorConfig,
  IconColorPreset,
  NotificationItem,
  ThemeMode,
  WindowState,
} from '../../types/os';
import { ICON_COLOR_PRESETS, resolveIconColor } from '../../utils/osLogic';

interface LauncherOverlayProps {
  open: boolean;
  iconColors: IconColorConfig;
  recentFiles: FileItem[];
  onClose: () => void;
  onOpenApp: (appId: AppId, arg?: string) => void;
  onOpenRecentFile: (file: FileItem) => void;
  onRunQuickCmd: (cmd: string) => void;
  onOpenLock: () => void;
}

export function LauncherOverlay({
  open,
  iconColors,
  recentFiles,
  onClose,
  onOpenApp,
  onOpenRecentFile,
  onRunQuickCmd,
  onOpenLock,
}: LauncherOverlayProps) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | AppCategory>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  if (!open) return null;

  const trimmed = query.trim().toLowerCase();
  const filteredApps = cat === 'all' ? APPS : APPS.filter((a) => a.category === cat);
  const appHits = APPS.filter((a) => a.name.toLowerCase().includes(trimmed));
  const fileHits = recentFiles.filter((f) => f.name.toLowerCase().includes(trimmed));

  return (
    <section
      id="launcher-overlay"
      onClick={onClose}
      className="absolute inset-0 z-50 flex items-center justify-center p-gutter-lg bg-light-scrim/25 dark:bg-dark-scrim/50 wryxos-glass"
    >
      <div
        id="launcher-card"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-xl wryxos-glass bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
      >
        {/* Search Header */}
        <div className="p-gutter-lg border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center gap-gutter-md">
          <span className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary">
            search
          </span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search applications, files, settings, or terminal commands..."
            className="w-full bg-transparent border-none focus:ring-0 focus:outline-none font-body text-body-lg text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant"
          />
          <kbd className="hidden sm:inline-block px-gutter-sm py-gutter-xs rounded-sm bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            ESC
          </kbd>
        </div>

        {/* Body */}
        <div className="p-gutter-lg overflow-y-auto wryxos-scroll space-y-gutter-xl">
          {trimmed ? (
            <div className="space-y-gutter-sm">
              {appHits.length === 0 && fileHits.length === 0 ? (
                <div className="py-6 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No matches for &ldquo;{trimmed}&rdquo;
                </div>
              ) : (
                <>
                  {appHits.map((a) => {
                    const customColor = resolveIconColor(iconColors, a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onOpenApp(a.id)}
                        className="w-full flex items-center gap-gutter-md p-gutter-sm rounded-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-left"
                      >
                        <span
                          style={customColor ? { color: customColor } : undefined}
                          className={`material-symbols-outlined ${customColor ? '' : a.color}`}
                        >
                          {a.icon}
                        </span>
                        <span className="font-label text-label-lg">{a.name}</span>
                      </button>
                    );
                  })}
                  {fileHits.map((f) => (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => onOpenRecentFile(f)}
                      className="w-full flex items-center gap-gutter-md p-gutter-sm rounded-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-left"
                    >
                      <span className="material-symbols-outlined">description</span>
                      <span className="font-body text-body-md">{f.name}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-gutter-xl">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-gutter-md">
                  <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Pinned Applications
                  </h2>
                  <div className="flex items-center gap-gutter-xs">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'system', label: 'System' },
                        { id: 'security', label: 'Security' },
                        { id: 'productivity', label: 'Workspace' },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCat(c.id)}
                        className={`px-gutter-sm py-gutter-xs rounded-DEFAULT font-label text-label-sm transition-colors ${
                          cat === c.id
                            ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-gutter-md">
                  {filteredApps.map((a) => {
                    const customColor = resolveIconColor(iconColors, a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onOpenApp(a.id)}
                        className="flex flex-col items-center gap-1.5 p-gutter-md rounded-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors"
                      >
                        <span
                          style={customColor ? { color: customColor } : undefined}
                          className={`material-symbols-outlined text-[28px] ${customColor ? '' : a.color}`}
                        >
                          {a.icon}
                        </span>
                        <span className="font-label text-label-sm text-center">{a.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface mb-gutter-sm">
                    Recently Opened
                  </h3>
                  <div className="space-y-gutter-xs">
                    {recentFiles.slice(0, 4).map((f) => (
                      <button
                        key={f.name}
                        type="button"
                        onClick={() => onOpenRecentFile(f)}
                        className="w-full flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-left"
                      >
                        <span className="font-body text-body-md truncate">{f.name}</span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 ml-2">
                          {f.size}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface mb-gutter-sm">
                    Quick Commands
                  </h3>
                  <div className="space-y-gutter-xs">
                    {[
                      { cmd: 'neofetch', display: '$ neofetch', desc: 'System summary' },
                      { cmd: 'scan', display: '$ scan --safe', desc: 'Run threat audit' },
                      { cmd: 'theme cyber', display: '$ theme cyber', desc: 'Activate Cyber Mode' },
                    ].map((qc) => (
                      <button
                        key={qc.cmd}
                        type="button"
                        onClick={() => onRunQuickCmd(qc.cmd)}
                        className="w-full flex items-center justify-between p-gutter-sm rounded-md bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high text-left"
                      >
                        <span className="font-mono text-mono-sm text-light-primary dark:text-cyber-neon">
                          {qc.display}
                        </span>
                        <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {qc.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-gutter-lg py-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <img
              src={USER_AVATAR}
              alt="Alex Mercer"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                Alex Mercer
              </div>
              <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                sec-architect@wryxos.local
              </div>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => onOpenApp('settings')}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-DEFAULT bg-light-surface-container dark:bg-dark-surface-container-high hover:opacity-85 text-label-lg"
            >
              <span className="material-symbols-outlined text-[16px]">settings</span>
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={onOpenLock}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-DEFAULT bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container text-label-lg"
            >
              <span className="material-symbols-outlined text-[16px]">lock</span>
              <span>Lock</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

interface ControlCenterProps {
  open: boolean;
  theme: ThemeMode;
  iconColors: IconColorConfig;
  wifi: boolean;
  bluetooth: boolean;
  airplane: boolean;
  dnd: boolean;
  brightness: number;
  volume: number;
  onToggleKey: (key: 'wifi' | 'bluetooth' | 'airplane' | 'dnd') => void;
  onSetTheme: (mode: ThemeMode) => void;
  onSetIconPreset: (preset: IconColorPreset) => void;
  onOpenIconSettings: () => void;
  onChangeBrightness: (val: number) => void;
  onChangeVolume: (val: number) => void;
}

export function ControlCenter({
  open,
  theme,
  iconColors,
  wifi,
  bluetooth,
  airplane,
  dnd,
  brightness,
  volume,
  onToggleKey,
  onSetTheme,
  onSetIconPreset,
  onOpenIconSettings,
  onChangeBrightness,
  onChangeVolume,
}: ControlCenterProps) {
  if (!open) return null;

  const toggles = [
    { key: 'wifi', label: 'Wi-Fi', icon: 'wifi', active: wifi && !airplane },
    { key: 'bluetooth', label: 'Bluetooth', icon: 'bluetooth', active: bluetooth && !airplane },
    { key: 'airplane', label: 'Airplane', icon: 'airplanemode_active', active: airplane },
    { key: 'dnd', label: 'Do Not Disturb', icon: 'do_not_disturb_on', active: dnd },
    { key: 'dark', label: 'Dark Mode', icon: 'dark_mode', active: theme === 'dark' },
    { key: 'cyber', label: 'Cyber Mode', icon: 'shield_lock', active: theme === 'cyber' },
  ] as const;

  return (
    <aside
      id="control-center"
      onClick={(e) => e.stopPropagation()}
      className="absolute top-11 right-3 z-50 w-80 rounded-xl wryxos-glass bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl p-gutter-lg space-y-gutter-lg"
    >
      <div className="flex items-center justify-between">
        <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
          Control Center
        </span>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          v2.6.0
        </span>
      </div>

      <div className="grid grid-cols-2 gap-gutter-sm">
        {toggles.map((it) => (
          <button
            key={it.key}
            type="button"
            onClick={() => {
              if (it.key === 'dark') onSetTheme(theme === 'dark' ? 'light' : 'dark');
              else if (it.key === 'cyber') onSetTheme(theme === 'cyber' ? 'light' : 'cyber');
              else onToggleKey(it.key);
            }}
            className={`flex items-center gap-gutter-sm p-gutter-md rounded-lg border text-left transition-colors ${
              it.active
                ? 'bg-light-primary text-light-on-primary border-transparent dark:bg-dark-primary dark:text-dark-on-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant/50 dark:border-dark-outline-variant/50'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">{it.icon}</span>
            <span className="font-label text-label-sm">{it.label}</span>
          </button>
        ))}
      </div>

      <div className="space-y-gutter-md p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container">
        <label className="block space-y-gutter-xs">
          <div className="flex items-center justify-between font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]">brightness_6</span> Display
              Brightness
            </span>
            <span className="tabular-nums font-mono">{brightness}%</span>
          </div>
          <input
            type="range"
            min={40}
            max={100}
            value={brightness}
            onChange={(e) => onChangeBrightness(Number(e.target.value))}
            className="w-full accent-light-primary dark:accent-dark-primary"
          />
        </label>

        <label className="block space-y-gutter-xs">
          <div className="flex items-center justify-between font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]">volume_up</span> Master Volume
            </span>
            <span className="tabular-nums font-mono">{volume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            className="w-full accent-light-primary dark:accent-dark-primary"
          />
        </label>
      </div>

      {/* Quick Icon Color Swatches */}
      <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container space-y-gutter-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-[15px]">palette</span>
            Icon Colors
          </span>
          <button
            type="button"
            onClick={onOpenIconSettings}
            className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
          >
            Customize
          </button>
        </div>
        <div className="flex items-center justify-between gap-1.5">
          {ICON_COLOR_PRESETS.slice(0, 7).map((preset) => {
            const active = iconColors.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.label}
                aria-label={`Set icon color preset to ${preset.label}`}
                onClick={() => onSetIconPreset(preset.id)}
                className={`w-7 h-7 rounded-full p-0.5 border-2 transition-transform hover:scale-110 ${
                  active
                    ? 'border-light-primary dark:border-dark-primary scale-105'
                    : 'border-transparent'
                }`}
              >
                <span
                  style={{ background: preset.swatch }}
                  className="block w-full h-full rounded-full"
                />
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

interface NotificationCenterProps {
  open: boolean;
  dnd: boolean;
  notifications: NotificationItem[];
  onToggleDnd: () => void;
  onClearAll: () => void;
}

export function NotificationCenter({
  open,
  dnd,
  notifications,
  onToggleDnd,
  onClearAll,
}: NotificationCenterProps) {
  if (!open) return null;

  return (
    <aside
      id="notification-center"
      onClick={(e) => e.stopPropagation()}
      className="absolute top-11 right-3 z-50 w-80 sm:w-96 rounded-xl wryxos-glass bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl p-gutter-lg flex flex-col max-h-[75vh]"
    >
      <div className="flex items-center justify-between mb-gutter-md">
        <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
          Notifications
        </span>
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            onClick={onToggleDnd}
            className="px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            {dnd ? 'DND: On' : 'DND: Off'}
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
          >
            Clear All
          </button>
        </div>
      </div>

      <div className="space-y-gutter-sm overflow-y-auto wryxos-scroll flex-1">
        {notifications.length === 0 ? (
          <div className="py-8 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            All caught up. No new notifications.
          </div>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-lg">{n.title}</span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                  {n.time}
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {n.body}
              </p>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
}

export function ContextMenu({ menu, onClose }: ContextMenuProps) {
  if (!menu) return null;

  const left = Math.min(menu.x, window.innerWidth - 220);
  const top = Math.min(menu.y, window.innerHeight - 200);

  return (
    <div
      id="context-menu"
      onClick={(e) => e.stopPropagation()}
      style={{ left: `${left}px`, top: `${top}px` }}
      className="absolute z-[60] w-52 rounded-lg wryxos-glass bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl py-gutter-xs"
    >
      {menu.items.map((it) => (
        <button
          key={it.label}
          type="button"
          onClick={() => {
            onClose();
            it.action();
          }}
          className="w-full px-gutter-md py-1.5 text-left font-body text-body-md hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary"
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

interface AltTabOverlayProps {
  open: boolean;
  iconColors: IconColorConfig;
  windows: WindowState[];
  focusedWindowId: string | null;
}

export function AltTabOverlay({ open, iconColors, windows, focusedWindowId }: AltTabOverlayProps) {
  if (!open) return null;
  const openWins = windows.filter((w) => !w.minimized);
  if (openWins.length === 0) return null;

  return (
    <div
      id="alt-tab-overlay"
      className="absolute inset-0 z-[70] flex items-center justify-center bg-light-scrim/20 dark:bg-dark-scrim/40 pointer-events-none"
    >
      <div className="flex items-center gap-gutter-md p-gutter-lg rounded-xl wryxos-glass bg-light-surface-container-lowest/90 dark:bg-dark-surface-container-low/95 border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl">
        {openWins.map((w) => {
          const app = APPS.find((a) => a.id === w.appId) || APPS[0];
          const active = w.id === focusedWindowId;
          const customColor = resolveIconColor(iconColors, app.id);
          return (
            <div
              key={w.id}
              className={`flex flex-col items-center gap-1.5 p-gutter-md rounded-lg border ${
                active
                  ? 'border-light-primary bg-light-primary/10 dark:border-cyber-neon dark:bg-cyber-neon/15'
                  : 'border-transparent'
              }`}
            >
              <span
                style={customColor ? { color: customColor } : undefined}
                className={`material-symbols-outlined text-[28px] ${customColor ? '' : app.color}`}
              >
                {app.icon}
              </span>
              <span className="font-label text-label-sm">{w.title}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface LockScreenProps {
  locked: boolean;
  time24: string;
  onUnlock: () => void;
}

export function LockScreen({ locked, time24, onUnlock }: LockScreenProps) {
  if (!locked) return null;

  return (
    <div
      id="lock-screen"
      className="absolute inset-0 z-[80] flex flex-col items-center justify-center wryxos-glass bg-dark-surface/85 text-dark-on-surface"
    >
      <div className="text-center space-y-gutter-md">
        <div className="font-display text-display-lg tabular-nums">{time24}</div>
        <div className="font-body text-body-lg text-dark-on-surface-variant">
          Monday, December 14
        </div>
        <img
          src={USER_AVATAR}
          alt="Alex Mercer"
          referrerPolicy="no-referrer"
          className="w-20 h-20 rounded-full object-cover mx-auto border-2 border-dark-primary shadow-lg"
        />
        <div className="font-headline text-title-lg">Alex Mercer</div>
        <button
          type="button"
          onClick={onUnlock}
          className="px-gutter-xl py-gutter-sm rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg shadow-lg"
        >
          Unlock WryxOS
        </button>
      </div>
    </div>
  );
}
