/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { FullscreenNoVncHud } from './components/FullscreenNoVncHud';
import { OsDock } from './components/OsDock';
import { OsMenuBar } from './components/OsMenuBar';
import { OsWindowFrame } from './components/OsWindowFrame';
import { VmControlHeader } from './components/VmControlHeader';
import { WryxHubOtherViews } from './components/WryxHubOtherViews';
import './wryxos.css';
import { WryxHubSidebar } from './components/WryxHubSidebar';
import { BrowserApp } from './components/apps/BrowserApp';
import { CodeEditorApp } from './components/apps/CodeEditorApp';
import { FileManagerApp } from './components/apps/FileManagerApp';
import { LinuxTerminalApp } from './components/apps/LinuxTerminalApp';
import {
  isSettingsTab,
  SettingsApp,
  type SettingsTab,
} from './components/apps/SettingsApp';
import { SystemMonitorApp } from './components/apps/SystemMonitorApp';
import { WryxPkgApp } from './components/apps/WryxPkgApp';
import {
  INITIAL_CODE_FILES,
  INITIAL_FS_ENTRIES,
  WALLPAPER_SRC,
} from './data/initialFs';
import {
  AppId,
  CodeFile,
  HubSection,
  ProcessItem,
  TelemetrySnapshot,
  VmStatus,
  WindowLayoutMode,
  WindowState,
} from './types/wryxos';
import {
  bootManager,
  fs,
  getDefaultAppForPath,
  getUserPreferences,
  initializeNotifications,
  memoryManager,
  onPreferencesChanged,
  processManager,
  registerOpenPathHandler,
  shutdownNotifications,
  useFsEvents,
  type FsEntry as SystemFsEntry,
  type UserPreferences,
} from './system';
import type { BootMode } from './system/bootPreferences';
import { lifecycleManager } from './system/lifecycle';
import * as offline from './system/offline';
import { persistSnapshot } from './storage';
import { isValidImageSource } from '../../utils/imageLogic';
import {
  initializeCompanion,
  getStatus,
  onStatusChange,
} from './system/companion';

function createInitialWindows(mode: BootMode = 'normal'): Record<AppId, WindowState> {
  const windows: Record<AppId, WindowState> = {
    editor: {
      id: 'editor',
      title: 'WryxCode - boot.ts',
      isOpen: true,
      isMinimized: false,
      isMaximized: false,
      zIndex: 21,
      x: 128,
      y: 24,
      width: 540,
      height: 390,
    },
    terminal: {
      id: 'terminal',
      title: 'wryxterm ~ (WryxOS)',
      isOpen: true,
      isMinimized: false,
      isMaximized: false,
      zIndex: 22,
      x: 390,
      y: 230,
      width: 560,
      height: 340,
    },
    files: {
      id: 'files',
      title: 'File Manager — /home/wryx/projects',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 20,
      x: 200,
      y: 72,
      width: 520,
      height: 340,
    },
    monitor: {
      id: 'monitor',
      title: 'System Monitor',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 20,
      x: 270,
      y: 105,
      width: 470,
      height: 310,
    },
    browser: {
      id: 'browser',
      title: 'Chromium — WryxOS Browser',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 23,
      x: 132,
      y: 24,
      width: 640,
      height: 410,
    },
    settings: {
      id: 'settings',
      title: 'WryxOS Settings',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 20,
      x: 320,
      y: 130,
      width: 470,
      height: 330,
    },
    wryxpkg: {
      id: 'wryxpkg',
      title: 'WryxPKG — Application Manager',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 24,
      x: 170,
      y: 52,
      width: 780,
      height: 520,
    },
  };

  // Start from a clean desktop. The selected boot mode decides whether any
  // application window opens at login; quitting never leaves windows behind.
  const openOnBoot: AppId[] =
    mode === 'developer'
      ? ['terminal', 'monitor']
      : mode === 'recovery' || mode === 'safe'
        ? ['settings']
        : mode === 'linux'
          ? ['terminal']
          : [];
  (Object.keys(windows) as AppId[]).forEach((id) => {
    windows[id] = {
      ...windows[id],
      isOpen: openOnBoot.includes(id),
      isMinimized: false,
      isMaximized: false,
    };
  });
  return windows;
}

const VALID_APP_IDS: AppId[] = [
  'terminal',
  'editor',
  'monitor',
  'files',
  'browser',
  'settings',
  'wryxpkg',
];

function resolveWallpaperSrc(wallpaper: string | null | undefined): string {
  return wallpaper && isValidImageSource(wallpaper) ? wallpaper : WALLPAPER_SRC;
}

function applyPreferencePresentation(preferences: UserPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.wryxTheme = preferences.theme.mode;
  root.dataset.wryxAccent = preferences.theme.accentColor;
  root.dataset.wryxHighContrast = String(preferences.accessibility.highContrast);
  root.dataset.wryxLargeText = String(preferences.accessibility.largeText);
  root.dataset.wryxReducedMotion = String(
    preferences.accessibility.reducedMotion || preferences.windows.reduceMotion,
  );
  root.dataset.wryxFocusIndicator = String(preferences.accessibility.focusIndicator);
  root.dataset.wryxScreenReader = String(preferences.accessibility.screenReaderOptimized);
  root.style.setProperty('--wryx-font-scale', String(preferences.theme.fontScale));
}

function shortcutMatches(event: KeyboardEvent, shortcut: { key: string; ctrl?: boolean; meta?: boolean; shift?: boolean; alt?: boolean }): boolean {
  return (
    event.key.toLowerCase() === shortcut.key.toLowerCase() &&
    !!event.ctrlKey === !!shortcut.ctrl &&
    !!event.metaKey === !!shortcut.meta &&
    !!event.shiftKey === !!shortcut.shift &&
    !!event.altKey === !!shortcut.alt
  );
}

export default function App({
  onQuit,
  bootMode = 'normal',
}: {
  onQuit?: () => void;
  bootMode?: BootMode;
}) {
  const [activeSection, setActiveSection] = useState<HubSection>('dev-zone');
  const [unreadInbox, setUnreadInbox] = useState(3);
  const [vmStatus, setVmStatus] = useState<VmStatus>('running');
  const [layoutMode, setLayoutMode] = useState<WindowLayoutMode>('desktop');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [streamStatus, setStreamStatus] = useState('Local Desktop');
  const [scrimLevel, setScrimLevel] = useState<'subtle' | 'deep'>('subtle');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('appearance');
  const [wallpaperSrc, setWallpaperSrc] = useState(() =>
    resolveWallpaperSrc(getUserPreferences().desktop.wallpaper),
  );
  const [wallpaperError, setWallpaperError] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [companionConnected, setCompanionConnected] = useState(false);
  const [companionPaired, setCompanionPaired] = useState(false);

  const [windows, setWindows] = useState<Record<AppId, WindowState>>(() =>
    createInitialWindows(bootMode),
  );
  const topZRef = useRef(26);

  const [codeFiles, setCodeFiles] = useState<CodeFile[]>(INITIAL_CODE_FILES);
  const [activeFileId, setActiveFileId] = useState<string>('boot');
  const [fsEntries, setFsEntries] = useState<Record<string, SystemFsEntry[]>>({});
  const [currentFilePath, setCurrentFilePath] = useState<string>('/home/wryx/projects');
  const [processes, setProcesses] = useState<ProcessItem[]>([]);

  // Telemetry only reports values the browser can actually observe:
  // JS heap (Chromium performance.memory) or WryxOS tracked memory, the
  // Storage API estimate, and the Network Information API when present.
  // Host CPU utilisation is not exposed by browsers and is reported as 0.
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    cpuTotal: 0,
    cores: [0, 0, 0, 0],
    ramUsedGb: 0,
    ramTotalGb: 0,
    swapUsedGb: 0,
    swapTotalGb: 0,
    diskUsedGb: 0,
    diskTotalGb: 0,
    rxMbps: 0,
    txMbps: 0,
    latencyMs: 0,
  });

  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const desktopRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const hydrateFilesystem = useCallback(async () => {
    try {
      const snapshot = await fs.snapshot();
      const entriesMap: Record<string, SystemFsEntry[]> = {};
      for (const dir of snapshot.entries) {
        entriesMap[dir.path] = dir.items;
      }
      setFsEntries(entriesMap);
      setCurrentFilePath(snapshot.cwd);
    } catch {
      setFsEntries(INITIAL_FS_ENTRIES as Record<string, SystemFsEntry[]>);
    }

    // Hydrate the UI process list from the real WryxOS process table instead
    // of the mock dataset.
    setProcesses(
      processManager.getAllProcesses().map((proc) => ({
        pid: proc.pid,
        name: proc.name,
        command: proc.command,
        user: 'wryx',
        cpu: 0,
        memoryMb: Math.round(proc.memoryBytes / (1024 * 1024)),
        state: proc.state === 'running' ? 'Running' : 'Sleeping',
        protected: proc.type === 'system',
      })),
    );
  }, []);

  const teardownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    initializeNotifications();
    return () => shutdownNotifications();
  }, []);

  useEffect(() => {
    const preferences = getUserPreferences();
    applyPreferencePresentation(preferences);
    setWallpaperSrc(resolveWallpaperSrc(preferences.desktop.wallpaper));

    return onPreferencesChanged((next) => {
      applyPreferencePresentation(next);
      setWallpaperSrc(resolveWallpaperSrc(next.desktop.wallpaper));
      setWallpaperError(false);
    });
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  // Initialize WryxBridge companion connection. The companion may not be
  // running; its status is reported through getStatus()/onStatusChange and the
  // client keeps retrying automatically, so the failed attempt is not an
  // unhandled rejection.
  useEffect(() => {
    initializeCompanion().catch(() => {
      // Status already reflects the failed connection and last error.
    });
  }, []);

  // Live telemetry from observable browser/runtime sources (no simulation).
  const refreshTelemetry = useCallback(() => {
    const memoryStats = memoryManager.getStats();
    const usedBytes = memoryStats.jsHeapUsed ?? memoryStats.virtualUsed + memoryStats.wasmBytes;
    const totalBytes = memoryStats.jsHeapLimit ?? memoryStats.virtualLimit;
    const GB = 1024 * 1024 * 1024;

    const connection =
      typeof navigator !== 'undefined'
        ? ((navigator as any).connection as
            | { downlink?: number; rtt?: number }
            | undefined)
        : undefined;
    const downlinkMbps =
      connection && typeof connection.downlink === 'number' && Number.isFinite(connection.downlink)
        ? connection.downlink
        : 0;
    const rttMs =
      connection && typeof connection.rtt === 'number' && Number.isFinite(connection.rtt)
        ? connection.rtt
        : 0;

    void (async () => {
      let diskUsedGb = 0;
      let diskTotalGb = 0;
      try {
        if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
          const estimate = await navigator.storage.estimate();
          diskUsedGb = (estimate.usage ?? 0) / GB;
          diskTotalGb = (estimate.quota ?? 0) / GB;
        }
      } catch {
        // Storage estimate is not available in this browser.
      }

      setTelemetry({
        cpuTotal: 0,
        cores: [0, 0, 0, 0],
        ramUsedGb: usedBytes / GB,
        ramTotalGb: totalBytes / GB,
        swapUsedGb: 0,
        swapTotalGb: 0,
        diskUsedGb,
        diskTotalGb,
        rxMbps: downlinkMbps,
        txMbps: 0,
        latencyMs: rttMs,
      });
    })();
  }, []);

  useEffect(() => {
    if (vmStatus !== 'running') return;
    refreshTelemetry();
    const interval = window.setInterval(refreshTelemetry, 2000);
    return () => window.clearInterval(interval);
  }, [vmStatus, refreshTelemetry]);

  // Boot hand-off. The WryxOS Boot Manager performs the real core, storage,
  // service and application initialization before this component mounts; here
  // we only hydrate React state from the booted system. If the desktop is
  // mounted without a completed boot (hot reload), the boot sequence runs now.
  useEffect(() => {
    if (vmStatus !== 'running') return;
    // A remount within the grace window (React StrictMode probe) cancels the
    // pending shutdown so services are not torn down mid-boot.
    if (teardownTimerRef.current !== null) {
      window.clearTimeout(teardownTimerRef.current);
      teardownTimerRef.current = null;
    }
    let mounted = true;

    async function hydrate() {
      try {
        const needsBoot =
          bootManager.getStage() !== 'ready' || !lifecycleManager.isRunning();
        if (needsBoot) {
          await bootManager.boot(bootMode);
        }
      } catch (error) {
        console.warn('Boot sequence did not complete:', error);
      }
      if (!mounted) return;
      offline.startBackgroundTasks();
      await hydrateFilesystem();
    }

    void hydrate();

    return () => {
      mounted = false;
      // Defer teardown one tick; lifecycle shutdown runs the registered hooks
      // (persist snapshot, stop services, stop monitoring, go offline).
      teardownTimerRef.current = window.setTimeout(() => {
        teardownTimerRef.current = null;
        if (!lifecycleManager.isRunning()) return;
        offline.stopBackgroundTasks();
        void lifecycleManager.shutdown('VM stopped');
      }, 50);
    };
  }, [vmStatus, bootMode, hydrateFilesystem]);

  // Announce the selected boot mode once the desktop is mounted.
  useEffect(() => {
    const notices: Record<BootMode, string> = {
      normal: '',
      safe: 'Safe Mode · essential services only',
      recovery: 'Recovery Mode · inspect and repair the system',
      developer: 'Developer Mode · diagnostics enabled',
      linux: 'Linux Integration Mode · Native Mode unless WryxBridge is connected',
    };
    const notice = notices[bootMode];
    if (notice) showToast(notice);
  }, [bootMode, showToast]);

  // Subscribe to companion status changes
  useEffect(() => {
    const unsubscribe = onStatusChange((status) => {
      setCompanionConnected(status.connected);
      setCompanionPaired(status.paired);
    });
    // Initial status
    const initialStatus = getStatus();
    setCompanionConnected(initialStatus.connected);
    setCompanionPaired(initialStatus.paired);
    return () => unsubscribe();
  }, []);

  // Subscribe to filesystem mutation events
  const fsEvents = useFsEvents();
  useEffect(() => {
    if (fsEvents.length === 0) return;
    let mounted = true;

    async function syncEvents() {
      const affected = new Set<string>(fsEvents.map((e: { seq: number; type: string; path: string }) => e.path));
      for (const path of affected) {
        try {
          const parent = path.includes('/') ? path.substring(0, path.lastIndexOf('/')) : '/';
          const list = await fs.listDirectory(parent || '/');
          if (!mounted) return;
          setFsEntries((prev) => ({ ...prev, [parent || '/']: list }));
          if (path !== parent) {
            const meta = await fs.getMetadata(path);
            if (!mounted) return;
            setFsEntries((prev) => {
              const arr = prev[parent || '/'] || [];
              const idx = arr.findIndex((e) => e.path === path);
              if (idx >= 0) {
                const next = [...arr];
                next[idx] = meta;
                return { ...prev, [parent || '/']: next };
              }
              return { ...prev, [parent || '/']: [...arr, meta] };
            });
          }
        } catch {
          // ignore transient errors
        }
      }
    }

    syncEvents();
  }, [fsEvents]);

  // Close desktop context menu on outside click
  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    document.addEventListener('click', closeMenu);
    return () => document.removeEventListener('click', closeMenu);
  }, []);

  // Sync fullscreen exit with Escape key or browser fullscreenchange
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        setIsFullscreen(false);
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFsChange);
    };

  }, [isFullscreen]);

  // Periodic snapshot persistence to active storage backend
  useEffect(() => {
    if (vmStatus !== 'running') return;
    const interval = window.setInterval(async () => {
      try {
        await persistSnapshot();
      } catch {
        // Ignore persistence errors
      }
    }, 30000);
    return () => window.clearInterval(interval);
  }, [vmStatus]);

  const exitFullscreen = () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setIsFullscreen(false);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      exitFullscreen();
      return;
    }
    const root = document.getElementById('wryxos-root');
    const target = (root?.closest('[data-devzone-shell]') as HTMLElement | null) ?? root ?? document.documentElement;
    if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {});
    }
    setIsFullscreen(true);
  };

  const focusWindow = (id: AppId) => {
    topZRef.current += 1;
    const z = topZRef.current;
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], zIndex: z },
    }));
  };

  const openApp = (id: AppId) => {
    if (layoutMode !== 'desktop') {
      setLayoutMode('desktop');
    }
    topZRef.current += 1;
    const z = topZRef.current;
    setWindows((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        isOpen: true,
        isMinimized: false,
        zIndex: z,
      },
    }));
  };

  const handleDockClick = (id: AppId) => {
    if (layoutMode !== 'desktop') {
      if (id === 'terminal') {
        setLayoutMode('focused-terminal');
        return;
      }
      if (id === 'editor') {
        setLayoutMode('focused-editor');
        return;
      }
      if (id === 'monitor') {
        setLayoutMode('focused-monitor');
        return;
      }
      setLayoutMode('desktop');
      openApp(id);
      return;
    }

    const win = windows[id];
    if (!win.isOpen || win.isMinimized) {
      openApp(id);
    } else {
      focusWindow(id);
    }
  };

  const minimizeWindow = (id: AppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMinimized: true },
    }));
  };

  const maximizeWindow = (id: AppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isMaximized: !prev[id].isMaximized },
    }));
  };

  const closeWindow = (id: AppId) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], isOpen: false, isMaximized: false },
    }));
  };

  const moveWindow = (id: AppId, x: number, y: number) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], x, y },
    }));
  };

  const resizeWindow = (id: AppId, width: number, height: number) => {
    setWindows((prev) => ({
      ...prev,
      [id]: { ...prev[id], width, height },
    }));
  };

  const handleRestartVm = () => {
    if (vmStatus === 'restarting') return;
    setVmStatus('restarting');
    showToast('Restarting WryxOS…');
    void (async () => {
      try {
        // Real restart: shutdown hooks persist the snapshot and stop services,
        // then the boot manager runs the full boot sequence again.
        await lifecycleManager.shutdown('VM restart requested');
        const result = await bootManager.boot(bootMode);
        if (!result.ok) {
          setVmStatus('stopped');
          showToast(`Restart failed: ${result.error ?? 'unknown error'}`);
          return;
        }
        await hydrateFilesystem();
        setVmStatus('running');
        showToast(result.recovered ? 'WryxOS restarted (recovered)' : 'WryxOS restarted');
      } catch (error) {
        setVmStatus('stopped');
        showToast(`Restart failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    })();
  };

  const closeAllWindows = () => {
    setWindows((prev) => {
      const next = { ...prev };
      (Object.keys(next) as AppId[]).forEach((id) => {
        next[id] = { ...next[id], isOpen: false, isMinimized: false, isMaximized: false };
      });
      return next;
    });
  };

  const handleTogglePower = () => {
    if (vmStatus === 'stopped') {
      setVmStatus('restarting');
      void (async () => {
        const result = await bootManager.boot(bootMode);
        if (result.ok) {
          await hydrateFilesystem();
          setVmStatus('running');
          showToast('WryxOS online');
        } else {
          setVmStatus('stopped');
          showToast(`Boot failed: ${result.error ?? 'unknown error'}`);
        }
      })();
      return;
    }

    // Power Off quits the OS: shutdown hooks persist state and stop services.
    closeAllWindows();
    setLayoutMode('desktop');
    setActiveSection('dev-zone');
    if (isFullscreen) exitFullscreen();
    setVmStatus('stopped');
    offline.stopBackgroundTasks();
    void lifecycleManager.shutdown('Power off');
    showToast('WryxOS powered off');
    onQuit?.();
  };
  const handleCreateDirectory = async (parentPath: string, name: string) => {
    const cleanName = name.replace(/[/\\]/g, '').trim();
    if (!cleanName) return;
    const newPath = `${parentPath}/${cleanName}`;
    try {
      await fs.createDirectory(newPath);
      showToast(`Created folder ${newPath}`);
    } catch (error) {
      showToast(`Failed to create folder: ${error}`);
    }
  };

  const handleCreateNewFolderShortcut = () => {
    const folderName = `workspace-${Math.floor(Math.random() * 90 + 10)}`;
    handleCreateDirectory(currentFilePath, folderName);
    openApp('files');
  };

  const handleCodeContentChange = (fileId: string, content: string) => {
    setCodeFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, content, dirty: true } : f))
    );
  };

  const handleSaveFile = async (fileId: string) => {
    const file = codeFiles.find((f) => f.id === fileId);
    if (!file) return;
    setCodeFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, dirty: false } : f))
    );
    try {
      await fs.writeFile(file.path, file.content, file.id);
      showToast(`Saved ${file.path}`);
    } catch (error) {
      showToast(`Save failed: ${error}`);
    }
  };

  const handleSaveAll = async () => {
    setCodeFiles((prev) => prev.map((f) => ({ ...f, dirty: false })));
    for (const file of codeFiles) {
      if (file.dirty) {
        try {
          await fs.writeFile(file.path, file.content, file.id);
        } catch {
          // ignore individual failures
        }
      }
    }
    showToast('All modified files saved to WryxFS');
  };

  const handleSelectCodeFile = (fileId: string) => {
    setActiveFileId(fileId);
    const chosen = codeFiles.find((f) => f.id === fileId);
    if (chosen) {
      setWindows((prev) => ({
        ...prev,
        editor: {
          ...prev.editor,
          title: `WryxCode — ${chosen.name}`,
        },
      }));
    }
  };

  const handleOpenCodeFileFromFiles = (fileId: string) => {
    handleSelectCodeFile(fileId);
    openApp('editor');
  };

  // WryxOpen: open a WryxFS path with the application associated with its
  // extension (WryxCode for text/code, Wryxterm for shell scripts).
  const codeFilesRef = useRef(codeFiles);
  codeFilesRef.current = codeFiles;
  const openAppRef = useRef(openApp);
  openAppRef.current = openApp;
  const toggleFullscreenRef = useRef(toggleFullscreen);
  toggleFullscreenRef.current = toggleFullscreen;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      for (const shortcut of getUserPreferences().shortcuts) {
        if (!shortcutMatches(event, shortcut)) continue;
        switch (shortcut.action) {
          case 'open_terminal':
            event.preventDefault();
            openAppRef.current('terminal');
            return;
          case 'open_file_manager':
            event.preventDefault();
            openAppRef.current('files');
            return;
          case 'open_code_editor':
            event.preventDefault();
            openAppRef.current('editor');
            return;
          case 'open_settings':
            event.preventDefault();
            setSettingsTab('appearance');
            openAppRef.current('settings');
            return;
          case 'toggle_fullscreen':
            event.preventDefault();
            toggleFullscreenRef.current();
            return;
          default:
            break;
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleOpenApp = (event: Event) => {
      const appId = (event as CustomEvent<{ appId?: unknown }>).detail?.appId;
      if (typeof appId === 'string' && VALID_APP_IDS.includes(appId as AppId)) {
        openAppRef.current(appId as AppId);
      }
    };

    const handleOpenSettings = (event: Event) => {
      const tab = (event as CustomEvent<{ tab?: unknown }>).detail?.tab;
      if (isSettingsTab(tab)) setSettingsTab(tab);
      openAppRef.current('settings');
    };

    window.addEventListener('wryxos:open-app', handleOpenApp);
    window.addEventListener('wryxos:open-settings', handleOpenSettings);
    return () => {
      window.removeEventListener('wryxos:open-app', handleOpenApp);
      window.removeEventListener('wryxos:open-settings', handleOpenSettings);
    };
  }, []);

  const handleOpenPath = useCallback(
    async (path: string, appId?: string): Promise<boolean> => {
      const targetApp = appId ?? getDefaultAppForPath(path) ?? 'editor';
      if (targetApp === 'terminal') {
        openAppRef.current('terminal');
        showToast(`Wryxterm ready for ${path}`);
        return true;
      }
      if (targetApp !== 'editor') {
        showToast(`WryxOpen: ${targetApp} cannot open ${path}`);
        return false;
      }

      const existing = codeFilesRef.current.find(
        (f) => f.path === path || f.path === path.replace(/^\//, '') || `/${f.path}` === path,
      );
      if (existing) {
        setActiveFileId(existing.id);
        openAppRef.current('editor');
        return true;
      }

      try {
        const { content } = await fs.readFile(path);
        const name = path.slice(path.lastIndexOf('/') + 1) || path;
        const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
        const language: CodeFile['language'] =
          ext === '.json' ? 'json' : ext === '.yaml' || ext === '.yml' ? 'yaml' : ext === '.tsx' || ext === '.jsx' ? 'tsx' : 'typescript';
        const id = `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const file: CodeFile = {
          id,
          name,
          path,
          folder: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '',
          language,
          content,
        };
        setCodeFiles((prev) => [...prev, file]);
        setActiveFileId(id);
        openAppRef.current('editor');
        showToast(`Opened ${path} in WryxCode`);
        return true;
      } catch (error) {
        showToast(`WryxOpen: ${error instanceof Error ? error.message : String(error)}`);
        return false;
      }
    },
    [showToast],
  );

  useEffect(() => registerOpenPathHandler(handleOpenPath), [handleOpenPath]);

  const handleKillProcess = (pid: number) => {
    setProcesses((prev) => prev.filter((p) => p.pid !== pid));
    void processManager
      .terminateProcess(pid)
      .then(() => showToast(`Terminated WryxOS process ${pid}`))
      .catch(() => showToast(`Process ${pid} is no longer running`));
  };

  const handleReconnectStream = () => {
    // WryxOS runs locally in this browser tab; there is no remote stream to
    // reconnect. Refresh the observable telemetry instead.
    refreshTelemetry();
    setStreamStatus('Local Desktop');
    showToast('Desktop session is local; telemetry refreshed');
  };

  const activeFileHasUnsaved = codeFiles.some((f) => f.dirty);

  // Window management preferences
  const windowPrefs = getUserPreferences().windows;
  const snapGrid = windowPrefs.snapToGrid ? windowPrefs.gridSize : 0;
  const animationsEnabled = windowPrefs.animationsEnabled;

  // Desktop icon preferences
  const desktopPrefs = getUserPreferences().desktop;
  const showDesktopIcons = desktopPrefs.showDesktopIcons;
  const desktopIconSize = desktopPrefs.iconSize; // 'small' | 'medium' | 'large'

  const desktopShortcuts = isFullscreen
    ? [
        { id: 'files' as AppId, label: 'This PC', icon: 'computer', color: 'text-dark-secondary', path: '/home/wryx' },
        { id: 'browser' as AppId, label: 'Chromium', icon: 'public', color: 'text-dark-primary' },
        { id: 'terminal' as AppId, label: 'Terminal', icon: 'terminal', color: 'text-success' },
        { id: 'wryxpkg' as AppId, label: 'WryxPKG', icon: 'deployed_code', color: 'text-dark-primary' },
        { id: 'files' as AppId, label: 'Projects', icon: 'folder_open', color: 'text-dark-tertiary', path: '/home/wryx/projects' },
      ]
    : [
        { id: 'files' as AppId, label: 'This PC', icon: 'computer', color: 'text-dark-secondary', path: '/home/wryx' },
        { id: 'files' as AppId, label: 'Projects', icon: 'folder_open', color: 'text-dark-primary', path: '/home/wryx/projects' },
        { id: 'terminal' as AppId, label: 'Terminal', icon: 'terminal', color: 'text-success' },
        { id: 'wryxpkg' as AppId, label: 'WryxPKG', icon: 'deployed_code', color: 'text-dark-primary' },
        { id: 'editor' as AppId, label: 'WryxCode', icon: 'code_blocks', color: 'text-dark-secondary' },
        { id: 'monitor' as AppId, label: 'Monitor', icon: 'monitoring', color: 'text-dark-tertiary' },
      ];

  return (
    <div id="wryxos-root" className="w-full h-full min-h-0 flex bg-dark-surface-container-lowest overflow-hidden">
      {!isFullscreen && (
        <WryxHubSidebar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          unreadInbox={unreadInbox}
          companionConnected={companionConnected}
          companionPaired={companionPaired}
        />
      )}

      {activeSection !== 'dev-zone' && !isFullscreen ? (
        <WryxHubOtherViews
          section={activeSection}
          onReturnToDevZone={() => setActiveSection('dev-zone')}
          onClearInbox={() => setUnreadInbox(0)}
          unreadInbox={unreadInbox}
        />
      ) : (
        <main
          id="wryxos-shell"
          className={`flex-1 min-w-0 min-h-0 h-full flex flex-col bg-dark-surface ${
            isFullscreen ? 'fixed inset-0 z-50' : ''
          }`}
        >
          {!isFullscreen && (
            <VmControlHeader
              vmStatus={vmStatus}
              telemetry={telemetry}
              layoutMode={layoutMode}
              onRestart={handleRestartVm}
              onTogglePower={handleTogglePower}
              onToggleFullscreen={toggleFullscreen}
              isFullscreen={isFullscreen}
              onSaveAll={handleSaveAll}
              onRefreshStats={() => {
                refreshTelemetry();
                showToast('WryxOS telemetry refreshed');
              }}
              hasUnsavedFiles={activeFileHasUnsaved}
            />
          )}

          {/* WRYXOS DESKTOP ENVIRONMENT */}
          <section
            aria-label="WryxOS Desktop"
            className="relative flex-1 min-h-[720px] overflow-hidden flex flex-col justify-between bg-dark-surface-container-lowest"
          >
            {/* Wallpaper + Scrim */}
            {!wallpaperError ? (
              <img
                src={wallpaperSrc}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setWallpaperError(true)}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
              />
            ) : (
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-br from-dark-surface-container-lowest via-dark-primary-container/20 to-dark-secondary-container/20 pointer-events-none"
              />
            )}
            <div
              className={`absolute inset-0 pointer-events-none transition-colors ${
                scrimLevel === 'deep'
                  ? 'bg-dark-surface-container-lowest/55'
                  : 'bg-dark-surface-container-lowest/25'
              }`}
            />

            {/* TOP OS MENU BAR */}
            <OsMenuBar
              isFullscreen={isFullscreen}
              streamStatus={streamStatus}
              telemetry={telemetry}
              layoutMode={layoutMode}
              onOpenApp={openApp}
              onSetLayoutMode={(mode) => {
                setLayoutMode(mode);
                if (mode === 'focused-editor') {
                  handleSelectCodeFile('fs-api');
                }
              }}
              onCreateFolder={handleCreateNewFolderShortcut}
              onExitFullscreen={exitFullscreen}
              onResetWindows={() => setWindows(createInitialWindows(bootMode))}
            />

            {/* COMPANION STATUS */}
          {companionConnected || companionPaired ? (
            <div className="fixed top-4 left-4 z-30 flex items-center gap-2">
              <span className="px-3 py-1 rounded bg-dark-primary-container/30 text-dark-on-primary text-caption-xs">
                {companionPaired ? 'WryxBridge Paired' : 'WryxBridge Connected'}
              </span>
            </div>
          ) : undefined}
          {/* WRYXOS STOPPED / RESTARTING OVERLAY */}
            {vmStatus !== 'running' ? (
              <div className="relative z-20 flex-1 flex items-center justify-center p-gutter-lg">
                <div className="max-w-md w-full rounded-lg bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl p-gutter-lg flex flex-col items-center text-center gap-gutter-md">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      vmStatus === 'restarting'
                        ? 'bg-warning/20 text-warning'
                        : 'bg-danger/20 text-danger'
                    }`}
                  >
                    <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                      {vmStatus === 'restarting' ? 'restart_alt' : 'power_settings_new'}
                    </span>
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-md text-dark-on-surface">
                      {vmStatus === 'restarting'
                        ? 'Restarting WryxOS…'
                        : 'WryxOS is Powered Off'}
                    </h2>
                    <p className="font-body text-body-sm text-dark-on-surface-variant mt-1">
                      {vmStatus === 'restarting'
                        ? 'Running the boot sequence: KERNEXT core, WryxFS, system services and applications.'
                        : 'Your WryxFS files remain persisted in the selected storage backend. Start WryxOS to resume your session.'}
                    </p>
                  </div>
                  {vmStatus === 'stopped' && (
                    <button
                      type="button"
                      onClick={handleTogglePower}
                      className="px-4 py-2 rounded bg-dark-primary-container text-dark-on-primary-container hover:bg-dark-primary hover:text-dark-on-primary font-label text-label-lg transition-colors"
                    >
                      Start WryxOS
                    </button>
                  )}
                </div>
              </div>
            ) : layoutMode === 'focused-terminal' ? (
              <LinuxTerminalApp
                variant="focused"
                fsEntries={fsEntries}
                codeFiles={codeFiles}
                processes={processes}
                telemetry={telemetry}
                onCreateDirectory={handleCreateDirectory}
                onMinimize={() => {
                  setLayoutMode('desktop');
                  minimizeWindow('terminal');
                }}
                onMaximize={() => setLayoutMode('desktop')}
                onClose={() => {
                  setLayoutMode('desktop');
                  closeWindow('terminal');
                }}
              />
            ) : layoutMode === 'focused-editor' ? (
              <CodeEditorApp
                variant="focused"
                files={codeFiles}
                activeFileId={activeFileId}
                onSelectFile={handleSelectCodeFile}
                onChangeContent={handleCodeContentChange}
                onSaveFile={handleSaveFile}
                onMinimize={() => {
                  setLayoutMode('desktop');
                  minimizeWindow('editor');
                }}
                onMaximize={() => setLayoutMode('desktop')}
                onClose={() => {
                  setLayoutMode('desktop');
                  closeWindow('editor');
                }}
              />
            ) : layoutMode === 'focused-monitor' ? (
              <SystemMonitorApp
                variant="focused"
                onKillProcess={handleKillProcess}
                onMinimize={() => {
                  setLayoutMode('desktop');
                  minimizeWindow('monitor');
                }}
                onMaximize={() => setLayoutMode('desktop')}
                onClose={() => {
                  setLayoutMode('desktop');
                  closeWindow('monitor');
                }}
              />
            ) : (
              /* DESKTOP CANVAS: SHORTCUTS + FLOATING WINDOWS */
              <div
                ref={desktopRef}
                id="desktop-surface"
                onContextMenu={(e) => {
                  if ((e.target as HTMLElement).closest('.os-window')) return;
                  e.preventDefault();
                  const rect = desktopRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  setContextMenu({
                    x: Math.min(rect.width - 220, Math.max(8, e.clientX - rect.left)),
                    y: Math.min(rect.height - 150, Math.max(8, e.clientY - rect.top)),
                  });
                }}
                className="relative flex-1 w-full overflow-hidden p-gutter-md"
              >
                {/* Desktop Shortcuts Grid (Left Column) */}
                {showDesktopIcons && (
                  <div
                    className={`relative z-10 flex flex-col gap-gutter-sm ${
                      desktopIconSize === 'small' ? 'w-20' :
                      desktopIconSize === 'large' ? 'w-28' : 'w-24'
                    }`}
                  >
                    {desktopShortcuts.map((shortcut) => (
                      <button
                        key={shortcut.label}
                        type="button"
                        onClick={() => {
                          if (shortcut.path) setCurrentFilePath(shortcut.path);
                          openApp(shortcut.id);
                        }}
                        className="group flex flex-col items-center gap-1 p-2 rounded-md hover:bg-dark-surface-container-high/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary transition-colors duration-state-change"
                      >
                        <div
                          className={`${
                            desktopIconSize === 'small' ? 'w-9 h-9' :
                            desktopIconSize === 'large' ? 'w-13 h-13' : 'w-11 h-11'
                          } rounded-md bg-dark-surface-container/85 backdrop-blur-md border border-dark-outline-variant/50 flex items-center justify-center shadow-md ${shortcut.color}`}
                        >
                          <span
                            className={`material-symbols-outlined ${
                              desktopIconSize === 'small' ? 'text-title-lg' :
                              desktopIconSize === 'large' ? 'text-headline-md' : 'text-headline-lg'
                            }`} aria-hidden="true"
                          >
                            {shortcut.icon}
                          </span>
                        </div>
                        <span
                          className={`${
                            isFullscreen ? 'px-1.5 py-0.5 rounded bg-dark-surface-container-lowest/80' : 'drop-shadow'
                          } font-label ${
                            desktopIconSize === 'small' ? 'text-label-xs' :
                            desktopIconSize === 'large' ? 'text-label-base' : 'text-label-sm'
                          } text-dark-on-surface text-center`}
                        >
                          {shortcut.label}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Fullscreen WryxOS HUD */}
                {isFullscreen && (
                  <FullscreenNoVncHud
                    telemetry={telemetry}
                    streamStatus={streamStatus}
                    onReconnect={handleReconnectStream}
                    onNotice={showToast}
                  />
                )}

                {/* WINDOW: CODE EDITOR */}
                <OsWindowFrame
                  win={windows.editor}
                  icon="code"
                  iconColorClass="text-dark-secondary"
                  onFocus={focusWindow}
                  onMinimize={minimizeWindow}
                  onMaximize={maximizeWindow}
                  onClose={closeWindow}
                  onMove={moveWindow}
                  onResize={resizeWindow}
                  snapGrid={snapGrid}
                  animationsEnabled={animationsEnabled}
                  dockPosition={getUserPreferences().desktop.dockPosition}
                >
                  <CodeEditorApp
                    variant="windowed"
                    files={codeFiles}
                    activeFileId={activeFileId}
                    onSelectFile={handleSelectCodeFile}
                    onChangeContent={handleCodeContentChange}
                    onSaveFile={handleSaveFile}
                    onFocusMode={() => {
                      if (isFullscreen) exitFullscreen();
                      setLayoutMode('focused-editor');
                    }}
                  />
                </OsWindowFrame>

                {/* WINDOW: LINUX TERMINAL */}
                <OsWindowFrame
                  win={windows.terminal}
                  icon="terminal"
                  iconColorClass="text-success"
                  bgClassName="bg-dark-surface-container-lowest/95"
                  onFocus={focusWindow}
                  onMinimize={minimizeWindow}
                  onMaximize={maximizeWindow}
                  onClose={closeWindow}
                  onMove={moveWindow}
                  onResize={resizeWindow}
                  snapGrid={snapGrid}
                  animationsEnabled={animationsEnabled}
                  dockPosition={getUserPreferences().desktop.dockPosition}
                >
                  <LinuxTerminalApp
                    variant={isFullscreen ? 'fullscreen' : 'compact'}
                    fsEntries={fsEntries}
                    codeFiles={codeFiles}
                    processes={processes}
                    telemetry={telemetry}
                    onCreateDirectory={handleCreateDirectory}
                    onFocusMode={() => {
                      if (isFullscreen) exitFullscreen();
                      setLayoutMode('focused-terminal');
                    }}
                  />
                </OsWindowFrame>

                {/* WINDOW: FILE MANAGER */}
                <OsWindowFrame
                  win={{
                    ...windows.files,
                    title: `File Manager — ${currentFilePath}`,
                  }}
                  icon="folder"
                  iconColorClass="text-dark-primary"
                  onFocus={focusWindow}
                  onMinimize={minimizeWindow}
                  onMaximize={maximizeWindow}
                  onClose={closeWindow}
                  onMove={moveWindow}
                  onResize={resizeWindow}
                  snapGrid={snapGrid}
                  animationsEnabled={animationsEnabled}
                  dockPosition={getUserPreferences().desktop.dockPosition}
                >
                  <FileManagerApp
                    currentPath={currentFilePath}
                    onNavigate={setCurrentFilePath}
                    onOpenCodeFile={handleOpenCodeFileFromFiles}
                    onOpenPath={(path) => void handleOpenPath(path)}
                  />
                </OsWindowFrame>

                {/* WINDOW: SYSTEM MONITOR */}
                <OsWindowFrame
                  win={windows.monitor}
                  icon="monitoring"
                  iconColorClass="text-dark-tertiary"
                  onFocus={focusWindow}
                  onMinimize={minimizeWindow}
                  onMaximize={maximizeWindow}
                  onClose={closeWindow}
                  onMove={moveWindow}
                  onResize={resizeWindow}
                  snapGrid={snapGrid}
                  animationsEnabled={animationsEnabled}
                  dockPosition={getUserPreferences().desktop.dockPosition}
                >
                  <SystemMonitorApp
                    variant="windowed"
                    onKillProcess={handleKillProcess}
                    onFocusMode={() => {
                      if (isFullscreen) exitFullscreen();
                      setLayoutMode('focused-monitor');
                    }}
                  />
                </OsWindowFrame>

                {/* WINDOW: CHROMIUM BROWSER */}
                <OsWindowFrame
                  win={windows.browser}
                  icon="public"
                  iconColorClass="text-dark-secondary"
                  onFocus={focusWindow}
                  onMinimize={minimizeWindow}
                  onMaximize={maximizeWindow}
                  onClose={closeWindow}
                  onMove={moveWindow}
                  onResize={resizeWindow}
                  snapGrid={snapGrid}
                  animationsEnabled={animationsEnabled}
                  dockPosition={getUserPreferences().desktop.dockPosition}
                >
                  <BrowserApp
                    onOpenEditor={() => openApp('editor')}
                    onOpenMonitor={() => openApp('monitor')}
                  />
                </OsWindowFrame>

                {/* WINDOW: WRYXPKG APPLICATION MANAGER */}
                <OsWindowFrame
                  win={windows.wryxpkg}
                  icon="deployed_code"
                  iconColorClass="text-dark-primary"
                  onFocus={focusWindow}
                  onMinimize={minimizeWindow}
                  onMaximize={maximizeWindow}
                  onClose={closeWindow}
                  onMove={moveWindow}
                  onResize={resizeWindow}
                  snapGrid={snapGrid}
                  animationsEnabled={animationsEnabled}
                  dockPosition={getUserPreferences().desktop.dockPosition}
                >
                  <WryxPkgApp />
                </OsWindowFrame>

                {/* WINDOW: WRYXOS SETTINGS */}
                <OsWindowFrame
                  win={windows.settings}
                  icon="tune"
                  iconColorClass="text-dark-primary"
                  onFocus={focusWindow}
                  onMinimize={minimizeWindow}
                  onMaximize={maximizeWindow}
                  onClose={closeWindow}
                  onMove={moveWindow}
                  onResize={resizeWindow}
                  snapGrid={snapGrid}
                  animationsEnabled={animationsEnabled}
                  dockPosition={getUserPreferences().desktop.dockPosition}
                >
                  <SettingsApp
                    scrimLevel={scrimLevel}
                    onToggleScrim={() =>
                      setScrimLevel((s) => (s === 'subtle' ? 'deep' : 'subtle'))
                    }
                    layoutMode={layoutMode}
                    onSelectLayout={(mode) => {
                      if (isFullscreen) exitFullscreen();
                      setLayoutMode(mode);
                    }}
                    onOpenWryxPkg={() => openApp('wryxpkg')}
                    initialTab={
                      bootMode === 'recovery' || bootMode === 'safe'
                        ? 'recovery'
                        : bootMode === 'developer'
                          ? 'system'
                          : settingsTab
                    }
                  />
                </OsWindowFrame>

                {/* DESKTOP RIGHT-CLICK CONTEXT MENU */}
                {contextMenu && (
                  <ul
                    role="menu"
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    className="absolute w-52 rounded-md bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl py-1.5 z-50"
                  >
                    <li
                      role="menuitem"
                      onClick={() => {
                        openApp('terminal');
                        setContextMenu(null);
                      }}
                      className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        terminal
                      </span>
                      <span className="font-body text-body-sm">Open Terminal Here</span>
                    </li>
                    <li
                      role="menuitem"
                      onClick={() => {
                        handleCreateNewFolderShortcut();
                        setContextMenu(null);
                      }}
                      className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        create_new_folder
                      </span>
                      <span className="font-body text-body-sm">New Folder</span>
                    </li>
                    <li role="separator" className="my-1 border-t border-dark-outline-variant/40" />
                    <li
                      role="menuitem"
                      onClick={() => {
                        openApp('settings');
                        setContextMenu(null);
                      }}
                      className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-dark-primary-container hover:text-dark-on-primary-container cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        wallpaper
                      </span>
                      <span className="font-body text-body-sm">Personalize Desktop</span>
                    </li>
                  </ul>
                )}
              </div>
            )}

            {/* TOAST NOTIFICATION */}
            {toastMessage && (
              <div
                role="status"
                className="fixed bottom-24 right-6 z-50 px-3.5 py-2 rounded-md bg-dark-surface-container-high/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl font-mono text-mono-sm text-dark-on-surface"
              >
                {toastMessage}
              </div>
            )}

            {/* BOTTOM APP DOCK */}
            {vmStatus === 'running' && (
              <OsDock
                windows={windows}
                layoutMode={layoutMode}
                isFullscreen={isFullscreen}
                onDockClick={handleDockClick}
                position={getUserPreferences().desktop.dockPosition}
                iconSize={getUserPreferences().desktop.dockIconSize}
                autoHide={getUserPreferences().desktop.dockAutoHide}
              />
            )}
          </section>
        </main>
      )}
    </div>
  );
}









