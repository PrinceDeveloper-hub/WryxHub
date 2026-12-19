import React, { useEffect, useState } from 'react';
import { AVATAR_ALEX_SRC } from '../data/initialFs';
import { AppId, TelemetrySnapshot, WindowLayoutMode } from '../types/wryxos';
import {
  isSafeNotificationUrl,
  NotificationCenter,
  playNotificationSound,
  ToastContainer,
} from './NotificationCenter';
import {
  getUnreadCount,
  getUserPreferences,
  onNotification,
  onNotificationChange,
  type Notification,
  type NotificationAction,
} from '../system';

interface OsMenuBarProps {
  isFullscreen: boolean;
  streamStatus: string;
  telemetry: TelemetrySnapshot;
  layoutMode: WindowLayoutMode;
  onOpenApp: (id: AppId) => void;
  onSetLayoutMode: (mode: WindowLayoutMode) => void;
  onCreateFolder: () => void;
  onExitFullscreen: () => void;
  onResetWindows: () => void;
}

type MenuKey = 'apps' | 'file' | 'view' | 'window' | 'help' | null;

export const OsMenuBar: React.FC<OsMenuBarProps> = ({
  isFullscreen,
  streamStatus,
  telemetry,
  layoutMode,
  onOpenApp,
  onSetLayoutMode,
  onCreateFolder,
  onExitFullscreen,
  onResetWindows,
}) => {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(getUnreadCount);
  const [toasts, setToasts] = useState<Notification[]>([]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const close = () => setOpenMenu(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  // Keep the unread badge in sync with reads, archives and dismissals.
  useEffect(() => {
    const updateUnread = () => setUnreadCount(getUnreadCount());
    updateUnread();
    return onNotificationChange(updateUnread);
  }, []);

  // Subscribe to new notifications for toasts
  useEffect(() => {
    const unsub = onNotification((notification) => {
      const prefs = getUserPreferences().notifications;
      if (!prefs.enabled) return;
      if (prefs.soundEnabled) playNotificationSound(prefs.soundUrl);
      if (!prefs.showToasts) return;
      if (notification.priority === 'high' || notification.priority === 'critical') {
        setToasts((prev) => [...prev, notification]);
      }
    });
    return unsub;
  }, []);

  const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  const toggleMenu = (e: React.MouseEvent, menu: MenuKey) => {
    e.stopPropagation();
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const toggleNotificationCenter = (e: React.MouseEvent) => {
    e.stopPropagation();
    setNotificationCenterOpen((prev) => !prev);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleToastAction = (notification: Notification, action: NotificationAction) => {
    // Handle actions - could dispatch custom events for app integration
    if (action.action === 'open_app' && action.payload?.appId) {
      window.dispatchEvent(new CustomEvent('wryxos:open-app', { detail: action.payload }));
    } else if (action.action === 'open_settings' && action.payload?.tab) {
      window.dispatchEvent(new CustomEvent('wryxos:open-settings', { detail: action.payload }));
    } else if (action.action === 'open_url' && isSafeNotificationUrl(action.payload?.url)) {
      window.open(action.payload.url, '_blank', 'noopener,noreferrer');
    } else if (action.action === 'dismiss') {
      dismissToast(notification.id);
    }
    if (action.dismiss) dismissToast(notification.id);
  };

  return (
    <div
      className={`relative z-30 ${
        isFullscreen ? 'h-10' : 'h-9'
      } px-gutter-md bg-dark-surface-container-lowest/85 backdrop-blur-xl border-b border-dark-outline-variant/40 flex items-center justify-between gap-gutter-md shrink-0 select-none`}
    >
      {/* Left OS Menus */}
      <div className="flex items-center gap-gutter-xs relative">
        <button
          type="button"
          onClick={(e) => toggleMenu(e, 'apps')}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-state-change whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-body-md text-dark-primary" aria-hidden="true">
            {isFullscreen ? 'deployed_code' : 'terminal'}
          </span>
          <span className="font-title text-title-sm">WryxOS</span>
        </button>

        <button
          type="button"
          onClick={(e) => toggleMenu(e, 'apps')}
          className={`px-2 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-state-change font-label text-label-lg whitespace-nowrap shrink-0 ${
            openMenu === 'apps' ? 'bg-dark-surface-container-high' : ''
          }`}
        >
          Applications
        </button>

        <button
          type="button"
          onClick={(e) => toggleMenu(e, 'file')}
          className={`px-2 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-state-change font-label text-label-lg whitespace-nowrap shrink-0 ${
            openMenu === 'file' ? 'bg-dark-surface-container-high' : ''
          }`}
        >
          File
        </button>

        <button
          type="button"
          onClick={(e) => toggleMenu(e, 'view')}
          className={`hidden sm:inline-flex px-2 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-state-change font-label text-label-lg whitespace-nowrap shrink-0 ${
            openMenu === 'view' ? 'bg-dark-surface-container-high' : ''
          }`}
        >
          View
        </button>

        <button
          type="button"
          onClick={(e) => toggleMenu(e, 'window')}
          className={`hidden sm:inline-flex px-2 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-state-change font-label text-label-lg whitespace-nowrap shrink-0 ${
            openMenu === 'window' ? 'bg-dark-surface-container-high' : ''
          }`}
        >
          Window
        </button>

        <button
          type="button"
          onClick={(e) => toggleMenu(e, 'help')}
          className={`hidden md:inline-flex px-2 py-1 rounded hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-state-change font-label text-label-lg whitespace-nowrap shrink-0 ${
            openMenu === 'help' ? 'bg-dark-surface-container-high' : ''
          }`}
        >
          Help
        </button>

        {/* Applications Dropdown */}
        {openMenu === 'apps' && (
          <ul
            role="menu"
            className="absolute top-10 left-0 w-56 rounded-md bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl py-1.5 z-50"
          >
            {isFullscreen && (
              <li
                role="menuitem"
                onClick={() => {
                  onOpenApp('browser');
                  setOpenMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  public
                </span>
                <span className="font-body text-body-sm">Chromium (WryxOS Browser)</span>
              </li>
            )}
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('terminal');
                setOpenMenu(null);
              }}
              className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                terminal
              </span>
              <span className="font-body text-body-sm">Wryxterm (KERNEXT)</span>
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('files');
                setOpenMenu(null);
              }}
              className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                folder
              </span>
              <span className="font-body text-body-sm">File Manager</span>
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('editor');
                setOpenMenu(null);
              }}
              className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                code
              </span>
              <span className="font-body text-body-sm">Code Editor</span>
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('monitor');
                setOpenMenu(null);
              }}
              className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                monitoring
              </span>
              <span className="font-body text-body-sm">System Monitor</span>
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('wryxpkg');
                setOpenMenu(null);
              }}
              className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                deployed_code
              </span>
              <span className="font-body text-body-sm">WryxPKG Application Manager</span>
            </li>
            {!isFullscreen && (
              <li
                role="menuitem"
                onClick={() => {
                  onOpenApp('browser');
                  setOpenMenu(null);
                }}
                className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  public
                </span>
                <span className="font-body text-body-sm">Chromium (WryxOS Browser)</span>
              </li>
            )}
            <li role="separator" className="my-1 border-t border-dark-outline-variant/40" />
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('settings');
                setOpenMenu(null);
              }}
              className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                tune
              </span>
              <span className="font-body text-body-sm">OS Settings</span>
            </li>
          </ul>
        )}

        {/* File Dropdown */}
        {openMenu === 'file' && (
          <ul
            role="menu"
            className="absolute top-10 left-28 w-56 rounded-md bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl py-1.5 z-50"
          >
            <li
              role="menuitem"
              onClick={() => {
                onCreateFolder();
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">New Folder</span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant">Ctrl+Shift+N</span>
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('terminal');
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">Open Wryxterm</span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant">Ctrl+Alt+T</span>
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('editor');
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">Open WryxCode</span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant">Ctrl+K</span>
            </li>
          </ul>
        )}

        {/* View Dropdown (Quick Workspace Presets matching all Stitch screens) */}
        {openMenu === 'view' && (
          <ul
            role="menu"
            className="absolute top-10 left-40 w-60 rounded-md bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl py-1.5 z-50"
          >
            <li
              role="menuitem"
              onClick={() => {
                onSetLayoutMode('desktop');
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">Desktop Multi-Window</span>
              {layoutMode === 'desktop' && !isFullscreen && (
                <span className="material-symbols-outlined text-body-sm text-success">check</span>
              )}
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onSetLayoutMode('focused-terminal');
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">Focus: Wryxterm</span>
              {layoutMode === 'focused-terminal' && (
                <span className="material-symbols-outlined text-body-sm text-success">check</span>
              )}
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onSetLayoutMode('focused-editor');
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">Focus: Code Editor</span>
              {layoutMode === 'focused-editor' && (
                <span className="material-symbols-outlined text-body-sm text-success">check</span>
              )}
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onSetLayoutMode('focused-monitor');
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">Focus: System Monitor</span>
              {layoutMode === 'focused-monitor' && (
                <span className="material-symbols-outlined text-body-sm text-success">check</span>
              )}
            </li>
            <li role="separator" className="my-1 border-t border-dark-outline-variant/40" />
            <li
              role="menuitem"
              onClick={() => {
                if (isFullscreen) onExitFullscreen();
                else document.documentElement.requestFullscreen?.().catch(() => {});
                setOpenMenu(null);
              }}
              className="flex items-center justify-between px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm">
                {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Desktop'}
              </span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant">F11</span>
            </li>
          </ul>
        )}

        {/* Window Dropdown */}
        {openMenu === 'window' && (
          <ul
            role="menu"
            className="absolute top-10 left-52 w-52 rounded-md bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl py-1.5 z-50"
          >
            <li
              role="menuitem"
              onClick={() => {
                onSetLayoutMode('desktop');
                onResetWindows();
                setOpenMenu(null);
              }}
              className="flex items-center gap-2 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-md">grid_view</span>
              <span className="font-body text-body-sm">Reset Window Positions</span>
            </li>
          </ul>
        )}

        {/* Help Dropdown */}
        {openMenu === 'help' && (
          <ul
            role="menu"
            className="absolute top-10 left-64 w-64 rounded-md bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl py-1.5 z-50"
          >
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('terminal');
                setOpenMenu(null);
              }}
              className="px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm block">Shell Commands</span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant">
                ls, pwd, neofetch, df -h, free -h
              </span>
            </li>
            <li
              role="menuitem"
              onClick={() => {
                onOpenApp('settings');
                setOpenMenu(null);
              }}
              className="px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
            >
              <span className="font-body text-body-sm block">WryxOS System Info</span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant">
                WryxOS 0.1.0 · KERNEXT WASM
              </span>
            </li>
          </ul>
        )}
      </div>

      {/* Center Active Desktop Session Pill (Fullscreen mode) */}
      {isFullscreen && (
        <div className="hidden xl:flex items-center gap-gutter-sm px-3 py-1 rounded-full bg-dark-surface-container/90 border border-dark-outline-variant/50 shrink-0">
          <span
            role="status"
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success/20 text-success border border-success/30 shrink-0"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-success shrink-0" />
            <span className="font-label text-label-sm whitespace-nowrap">{streamStatus}</span>
          </span>
          <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums whitespace-nowrap">
            Local browser runtime · {telemetry.latencyMs}ms net RTT
          </span>
        </div>
      )}

      {/* Right System Tray */}
      <div className="flex items-center gap-gutter-md text-dark-on-surface shrink-0">
        <div className="hidden sm:flex items-center gap-gutter-sm text-dark-on-surface-variant">
          <span
            className="material-symbols-outlined text-body-md"
            title={typeof navigator !== 'undefined' && navigator.onLine ? 'Browser network online' : 'Browser network offline'}
          >
            wifi
          </span>
          <span
            className="material-symbols-outlined text-body-md"
            title="Browser audio output"
          >
            volume_up
          </span>
          {/* Notification Bell */}
          <button
            type="button"
            onClick={toggleNotificationCenter}
            className="relative p-1.5 rounded hover:bg-dark-surface-container-high text-dark-on-surface transition-colors"
            aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
          >
            <span className="material-symbols-outlined text-body-md">
              {unreadCount > 0 ? 'notifications_active' : 'notifications_none'}
            </span>
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-danger text-white text-[10px] font-mono flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-gutter-xs font-mono text-mono-sm text-dark-on-surface tabular-nums whitespace-nowrap">
          <span>{dateStr}</span>
          <span>{timeStr}</span>
        </div>

        <div className="flex items-center gap-1.5 pl-gutter-sm border-l border-dark-outline-variant/40 shrink-0">
          {!avatarError ? (
            <img
              src={AVATAR_ALEX_SRC}
              alt="wryx user"
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-5 h-5 rounded-full object-cover shrink-0"
            />
          ) : (
            <div className="w-5 h-5 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center text-[10px] font-bold">
              W
            </div>
          )}
          <span className="hidden md:inline font-label text-label-sm text-dark-on-surface whitespace-nowrap">
            wryx
          </span>
        </div>
      </div>

      {/* Notification Center */}
      <NotificationCenter
        isOpen={notificationCenterOpen}
        onClose={() => setNotificationCenterOpen(false)}
        position="top-right"
      />

      {/* Toast Container */}
      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        onAction={handleToastAction}
        duration={getUserPreferences().notifications.toastDuration}
      />
    </div>
  );
};


