import React, { useCallback, useEffect, useRef, useState } from 'react';
import './wryxos.css';
import { BottomDock } from './components/BottomDock';
import { DesktopIcons } from './components/DesktopIcons';
import { DesktopWidgets } from './components/DesktopWidgets';
import { MatrixCanvas } from './components/MatrixCanvas';
import { TopStatusBar } from './components/TopStatusBar';
import { WindowFrame } from './components/WindowFrame';
import { WryxOSBrowserApp } from './components/apps/WryxOSBrowserApp';
import { WryxOSCyberApp } from './components/apps/WryxOSCyberApp';
import { WryxOSFilesApp } from './components/apps/WryxOSFilesApp';
import {
  WryxOSCalendarApp,
  WryxOSMailApp,
  WryxOSMusicApp,
  WryxOSPhotosApp,
} from './components/apps/WryxOSMiniApps';
import { WryxOSMonitorApp } from './components/apps/WryxOSMonitorApp';
import { WryxOSSettingsApp } from './components/apps/WryxOSSettingsApp';
import { WryxOSStoreApp } from './components/apps/WryxOSStoreApp';
import { WryxOSTerminalApp } from './components/apps/WryxOSTerminalApp';
import {
  AltTabOverlay,
  ContextMenu,
  ControlCenter,
  LauncherOverlay,
  LockScreen,
  NotificationCenter,
} from './components/overlays/Overlays';
import {
  APPS,
  INITIAL_DESKTOP_ICONS,
  INITIAL_FILES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROCESSES,
  INITIAL_STORE_APPS,
  INITIAL_WIDGETS,
  INITIAL_WINDOWS,
  WALLPAPERS,
} from './data/initialData';
import {
  AppId,
  ContextMenuItem,
  ContextMenuState,
  CyberLog,
  DesktopIconState,
  FileItem,
  FileSystemMap,
  IconColorConfig,
  IconColorPreset,
  NotificationItem,
  ProcessItem,
  StoreApp,
  TerminalTab,
  ThemeMode,
  WallpaperKey,
  WidgetState,
  WindowState,
} from './types/os';
import {
  DEFAULT_ICON_COLORS,
  executeTerminalCommand,
  getNextTheme,
  normalizeHexColor,
  renameFileInMap,
  resolveThemeTransition,
} from './utils/osLogic';

const STORAGE_KEY = 'wryxos_state_v2';

function readStoredPrefs(): {
  theme?: ThemeMode;
  wallpaper?: WallpaperKey;
  iconColors?: IconColorConfig;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeStoredPrefs(prefs: {
  theme: ThemeMode;
  wallpaper: WallpaperKey;
  iconColors: IconColorConfig;
}) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in sandboxed iframes
  }
}

export default function App() {
  const saved = readStoredPrefs();

  const [theme, setThemeState] = useState<ThemeMode>(saved.theme || 'dark');
  const [wallpaper, setWallpaper] = useState<WallpaperKey>(saved.wallpaper || 'geometric');
  const [iconColors, setIconColors] = useState<IconColorConfig>(() => ({
    preset: saved.iconColors?.preset || DEFAULT_ICON_COLORS.preset,
    customHex: normalizeHexColor(saved.iconColors?.customHex || DEFAULT_ICON_COLORS.customHex),
    perApp: saved.iconColors?.perApp || {},
  }));
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(null);
  const [blurEnabled, setBlurEnabled] = useState(true);
  const [matrixEnabled, setMatrixEnabled] = useState((saved.theme || 'dark') === 'cyber');
  const [brightness, setBrightness] = useState(100);
  const [volume, setVolume] = useState(72);
  const [wifi, setWifi] = useState(true);
  const [bluetooth, setBluetooth] = useState(true);
  const [airplane, setAirplane] = useState(false);
  const [dnd, setDnd] = useState(false);
  const [firewallActive, setFirewallActive] = useState(true);

  const [windows, setWindows] = useState<WindowState[]>(INITIAL_WINDOWS);
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>('win-files');
  const zCounterRef = useRef(30);

  const [desktopIcons, setDesktopIcons] = useState<DesktopIconState[]>(INITIAL_DESKTOP_ICONS);
  const [widgets, setWidgets] = useState<WidgetState[]>(INITIAL_WIDGETS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [notesText, setNotesText] = useState(
    '• Review Zero-Trust rules\n• Test Cyber Mode grid\n• Deploy WryxOSKernel 6.12'
  );

  // Files state
  const [filesMap, setFilesMap] = useState<FileSystemMap>(INITIAL_FILES);
  const [filesPath, setFilesPath] = useState('/home/alex');
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(INITIAL_FILES['/home/alex'][3]);
  const [filesStatusMsg, setFilesStatusMsg] = useState('Renamed "noa" → "wryxoc"');

  // Terminal state
  const [terminalTabs, setTerminalTabs] = useState<TerminalTab[]>([
    {
      id: 't1',
      title: 'zsh — ~/Projects',
      cwd: '/home/alex',
      history: ['neofetch'],
      lines: [
        { type: 'cmd', text: 'alex@wryxos:~$ neofetch' },
        {
          type: 'out',
          text: ' __        __                 ___  ____  \n \\ \\      / / __ _   ___  __ / _ \\/ ___| \n  \\ \\ /\\ / / \'__| | | \\ \\/ /| | | \\___ \\ \n   \\ V  V /| |  | |_| |>  < | |_| |___) |\n    \\_/\\_/ |_|   \\__, /_/\\_\\ \\___/|____/ \n                 |___/                   \n\n OS: WryxOS 2.6.0 LTS (x86_64)\n Kernel: WryxOSKernel 6.12.4-cyber\n Shell: wryxos-zsh 5.9\n Security: Enclave Verified (98/100)',
        },
      ],
    },
  ]);
  const [activeTerminalTab, setActiveTerminalTab] = useState('t1');

  // Cyber & Monitor & Store & Settings state
  const [settingsCat, setSettingsCat] = useState('Appearance');
  const [cyberLogs, setCyberLogs] = useState<CyberLog[]>([
    { time: '12:44:12', level: 'INFO', msg: 'TLS 1.3 handshake verified on eth0 (10.8.0.2)' },
    { time: '12:41:05', level: 'PASS', msg: 'Port scan probe from 185.220.101.4 blocked' },
    { time: '12:35:49', level: 'INFO', msg: 'Enclave key rotation completed cleanly' },
  ]);
  const [storeApps, setStoreApps] = useState<StoreApp[]>(INITIAL_STORE_APPS);
  const [cpuHistory, setCpuHistory] = useState<number[]>([
    18, 22, 19, 25, 21, 17, 24, 20, 18, 19,
  ]);
  const [processes, setProcesses] = useState<ProcessItem[]>(INITIAL_PROCESSES);

  // Overlays
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [controlCenterOpen, setControlCenterOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [altTabOpen, setAltTabOpen] = useState(false);
  const [locked, setLocked] = useState(false);

  // Clock
  const [now, setNow] = useState(() => new Date());

  const desktopAreaRef = useRef<HTMLElement | null>(null);
  const customWpInputRef = useRef<HTMLInputElement | null>(null);
  const altTabTimerRef = useRef<number | null>(null);

  // Apply theme classes to <html> and <body>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'cyber-mode');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'cyber') {
      root.classList.add('dark', 'cyber-mode');
    }

    if (blurEnabled) {
      document.body.classList.remove('wryxos-no-blur');
    } else {
      document.body.classList.add('wryxos-no-blur');
    }

    writeStoredPrefs({ theme, wallpaper, iconColors });
  }, [theme, wallpaper, iconColors, blurEnabled]);

  // Clock & CPU telemetry ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
      setCpuHistory((prev) => {
        const last = prev[prev.length - 1] ?? 20;
        const nextCpu = Math.max(
          8,
          Math.min(68, last + Math.round((Math.random() - 0.5) * 8))
        );
        const next = [...prev, nextCpu];
        return next.length > 16 ? next.slice(next.length - 16) : next;
      });
    }, 2000);
    return () => window.clearInterval(id);
  }, []);

  const setTheme = useCallback((mode: ThemeMode) => {
    setWallpaper((prevWp) => {
      const resolved = resolveThemeTransition(mode, prevWp);
      setThemeState(resolved.theme);
      setMatrixEnabled(resolved.matrixEnabled);
      return resolved.wallpaper;
    });
  }, []);

  const closeOverlays = useCallback(() => {
    setLauncherOpen(false);
    setControlCenterOpen(false);
    setNotificationsOpen(false);
    setContextMenu(null);
    setAltTabOpen(false);
  }, []);

  const focusWindow = useCallback((winId: string) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) => prev.map((w) => (w.id === winId ? { ...w, z: nextZ } : w)));
    setFocusedWindowId(winId);
  }, []);

  const openApp = useCallback(
    (appId: AppId, arg?: string) => {
      if (appId === 'files' && arg) {
        setFilesPath(arg);
        setSelectedFile(null);
      }
      closeOverlays();

      setWindows((prev) => {
        const existing = prev.find((w) => w.appId === appId);
        const nextZ = ++zCounterRef.current;
        if (existing) {
          setFocusedWindowId(existing.id);
          return prev.map((w) =>
            w.id === existing.id ? { ...w, minimized: false, z: nextZ } : w
          );
        }
        const app = APPS.find((a) => a.id === appId);
        if (!app) return prev;
        const offset = (prev.length % 5) * 26;
        const isMobile = window.innerWidth < 768;
        const newWin: WindowState = {
          id: `win-${appId}-${Date.now()}`,
          appId,
          title: app.name,
          x: isMobile ? 8 : 140 + offset,
          y: isMobile ? 8 : 44 + offset,
          w: isMobile
            ? window.innerWidth - 16
            : appId === 'settings' || appId === 'cyber'
              ? 720
              : appId === 'files'
                ? 820
                : 640,
          h: isMobile ? window.innerHeight - 130 : 480,
          minW: 340,
          minH: 260,
          minimized: false,
          maximized: isMobile,
          z: nextZ,
        };
        setFocusedWindowId(newWin.id);
        return [...prev, newWin];
      });
    },
    [closeOverlays]
  );

  const closeWindow = useCallback(
    (winId: string) => {
      setWindows((prev) => {
        const remaining = prev.filter((w) => w.id !== winId);
        if (focusedWindowId === winId) {
          const top = [...remaining]
            .filter((w) => !w.minimized)
            .sort((a, b) => b.z - a.z)[0];
          setFocusedWindowId(top ? top.id : null);
        }
        return remaining;
      });
    },
    [focusedWindowId]
  );

  const toggleMinimize = useCallback((winId: string) => {
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== winId) return w;
        const nextMin = !w.minimized;
        if (!nextMin) {
          setFocusedWindowId(winId);
          return { ...w, minimized: false, z: ++zCounterRef.current };
        }
        return { ...w, minimized: true };
      })
    );
  }, []);

  const toggleMaximize = useCallback((winId: string) => {
    const nextZ = ++zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) =>
        w.id === winId ? { ...w, maximized: !w.maximized, z: nextZ } : w
      )
    );
    setFocusedWindowId(winId);
  }, []);

  const snapWindow = useCallback((winId: string, side: 'left' | 'right') => {
    const area = desktopAreaRef.current;
    const aw = area ? area.clientWidth : window.innerWidth;
    const ah = area ? area.clientHeight - 16 : window.innerHeight - 120;
    const nextZ = ++zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) => {
        if (w.id !== winId) return w;
        return {
          ...w,
          maximized: false,
          y: 8,
          h: Math.max(w.minH, ah),
          x: side === 'left' ? 8 : Math.floor(aw / 2) + 4,
          w: Math.max(w.minW, Math.floor(aw / 2) - 12),
          z: nextZ,
        };
      })
    );
    setFocusedWindowId(winId);
  }, []);

  const updateWindowGeometry = useCallback(
    (winId: string, patch: Partial<Pick<WindowState, 'x' | 'y' | 'w' | 'h'>>) => {
      setWindows((prev) => prev.map((w) => (w.id === winId ? { ...w, ...patch } : w)));
    },
    []
  );

  const minimizeAllWindows = useCallback(() => {
    setWindows((prev) => prev.map((w) => ({ ...w, minimized: true })));
    setFocusedWindowId(null);
  }, []);

  // File operations
  const handleCreateFolder = (dirPath: string) => {
    const dir = filesMap[dirPath] || [];
    const name = `untitled_folder_${dir.length + 1}`;
    const entry: FileItem = { name, type: 'folder', size: '--', modified: 'Just now' };
    setFilesMap((prev) => ({
      ...prev,
      [dirPath]: [entry, ...(prev[dirPath] || [])],
      [`${dirPath}/${name}`]: [],
    }));
    setSelectedFile(entry);
    setFilesStatusMsg(`Created folder "${name}"`);
    return name;
  };

  const handleRenameItem = (dirPath: string, oldName: string, newName: string) => {
    setFilesMap((prev) => {
      const { nextMap, updatedItem } = renameFileInMap(prev, dirPath, oldName, newName);
      if (updatedItem) setSelectedFile(updatedItem);
      return nextMap;
    });
    setFilesStatusMsg(`Renamed "${oldName}" → "${newName}"`);
  };

  const handleDeleteItem = (dirPath: string, name: string) => {
    setFilesMap((prev) => {
      const nextDir = (prev[dirPath] || []).filter((x) => x.name !== name);
      const nextMap: FileSystemMap = { ...prev, [dirPath]: nextDir };
      if (prev[`${dirPath}/${name}`]) {
        delete nextMap[`${dirPath}/${name}`];
      }
      return nextMap;
    });
    if (selectedFile?.name === name) setSelectedFile(null);
    setFilesStatusMsg(`Deleted "${name}"`);
  };

  // Terminal Command Execution
  const runTerminalCommand = useCallback(
    (tabId: string, rawCmd: string) => {
      let pendingThemeChange: ThemeMode | undefined;
      setTerminalTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== tabId) return tab;
          const res = executeTerminalCommand(tab, rawCmd, filesMap, theme);
          if (res.themeChange) pendingThemeChange = res.themeChange;
          return res.nextTab;
        })
      );
      if (pendingThemeChange) {
        setTheme(pendingThemeChange);
      }
    },
    [filesMap, setTheme, theme]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlays();
      } else if ((e.metaKey || e.ctrlKey) && e.code === 'Space') {
        e.preventDefault();
        setLauncherOpen((prev) => {
          const next = !prev;
          if (next) {
            setControlCenterOpen(false);
            setNotificationsOpen(false);
            setContextMenu(null);
          }
          return next;
        });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        openApp('files');
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 't') {
        e.preventDefault();
        openApp('terminal');
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        minimizeAllWindows();
      } else if (e.altKey && e.key === 'Tab') {
        e.preventDefault();
        const openWins = windows.filter((w) => !w.minimized);
        if (openWins.length < 2) return;
        const idx = openWins.findIndex((w) => w.id === focusedWindowId);
        const nextWin = openWins[(idx + 1) % openWins.length];
        focusWindow(nextWin.id);
        setAltTabOpen(true);
        if (altTabTimerRef.current) window.clearTimeout(altTabTimerRef.current);
        altTabTimerRef.current = window.setTimeout(() => setAltTabOpen(false), 1100);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeOverlays, focusWindow, focusedWindowId, minimizeAllWindows, openApp, windows]);

  const showContextMenu = useCallback((x: number, y: number, items: ContextMenuItem[]) => {
    setContextMenu({ x, y, items });
  }, []);

  const handleSetIconPreset = useCallback((preset: IconColorPreset) => {
    setIconColors((prev) => ({ ...prev, preset }));
  }, []);

  const handleSetCustomIconHex = useCallback((hex: string) => {
    const normalized = normalizeHexColor(hex);
    setIconColors((prev) => ({ ...prev, preset: 'custom', customHex: normalized }));
  }, []);

  const handleSetAppIconColor = useCallback((appId: AppId, hex: string) => {
    const normalized = normalizeHexColor(hex);
    setIconColors((prev) => ({
      ...prev,
      perApp: { ...prev.perApp, [appId]: normalized },
    }));
  }, []);

  const handleResetAppIconColor = useCallback((appId: AppId) => {
    setIconColors((prev) => {
      const nextPerApp = { ...prev.perApp };
      delete nextPerApp[appId];
      return { ...prev, perApp: nextPerApp };
    });
  }, []);

  const handleResetAllIconColors = useCallback(() => {
    setIconColors(DEFAULT_ICON_COLORS);
  }, []);

  const openIconColorSettings = useCallback(() => {
    setSettingsCat('Appearance');
    openApp('settings');
  }, [openApp]);

  const handleDesktopContextMenu = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.wryxos-window')) return;
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      { label: 'Open WryxOS Terminal', action: () => openApp('terminal') },
      { label: 'Open WryxOS Files', action: () => openApp('files') },
      {
        label: theme === 'cyber' ? 'Exit Cyber Mode' : 'Enable Cyber Mode',
        action: () => setTheme(theme === 'cyber' ? 'dark' : 'cyber'),
      },
      {
        label: 'Customize Icon Colors',
        action: openIconColorSettings,
      },
      {
        label: 'Change Wallpaper',
        action: () => {
          setSettingsCat('Wallpapers');
          openApp('settings');
        },
      },
      {
        label: 'Show All Widgets',
        action: () => setWidgets((prev) => prev.map((w) => ({ ...w, visible: true }))),
      },
    ]);
  };

  const handleCustomWallpaperFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomWallpaperUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const focusedWindow = windows.find((w) => w.id === focusedWindowId && !w.minimized);
  const activeAppLabel = focusedWindow ? focusedWindow.title : 'Desktop';
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const clockWithSeconds = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const lockTime24 = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const activeWallpaperSrc = customWallpaperUrl || WALLPAPERS[wallpaper].src;
  const brightnessDim = ((100 - brightness) / 100) * 0.7;

  return (
    <div
      id="wryxos-root"
      onClick={closeOverlays}
      className="relative w-full min-h-screen h-screen overflow-hidden flex flex-col select-none"
    >
      {/* Wallpaper Layer */}
      <div id="wallpaper-layer" className="absolute inset-0 z-0 transition-opacity duration-surface-enter">
        <img
          id="wallpaper-img"
          src={activeWallpaperSrc}
          alt="WryxOS Desktop Wallpaper"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div
          id="wallpaper-scrim"
          className="absolute inset-0 bg-light-surface/10 dark:bg-dark-surface/45 transition-colors duration-surface-enter"
        />
        <div
          id="cyber-grid-overlay"
          className={`absolute inset-0 cyber-grid-bg pointer-events-none transition-opacity duration-surface-enter ${
            theme === 'cyber' ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <MatrixCanvas active={theme === 'cyber' && matrixEnabled} />
      </div>

      {/* Brightness Overlay */}
      <div
        id="brightness-overlay"
        style={{ opacity: brightnessDim }}
        className="absolute inset-0 z-[90] bg-light-scrim pointer-events-none transition-opacity duration-state-change"
      />

      {/* TOP STATUS BAR */}
      <TopStatusBar
        theme={theme}
        iconColors={iconColors}
        activeAppLabel={activeAppLabel}
        timeStr={timeStr}
        wifi={wifi}
        bluetooth={bluetooth}
        airplane={airplane}
        volume={volume}
        hasUnreadNotifs={notifications.length > 0 && !dnd}
        onToggleLauncher={() => {
          setControlCenterOpen(false);
          setNotificationsOpen(false);
          setContextMenu(null);
          setLauncherOpen((o) => !o);
        }}
        onToggleControlCenter={() => {
          setLauncherOpen(false);
          setNotificationsOpen(false);
          setContextMenu(null);
          setControlCenterOpen((o) => !o);
        }}
        onToggleNotifications={() => {
          setLauncherOpen(false);
          setControlCenterOpen(false);
          setContextMenu(null);
          setNotificationsOpen((o) => !o);
        }}
        onToggleCyber={() => setTheme(theme === 'cyber' ? 'dark' : 'cyber')}
        onCycleTheme={() => setTheme(getNextTheme(theme))}
        onOpenApp={(appId) => openApp(appId)}
        onShowDesktop={minimizeAllWindows}
        onOpenLock={() => {
          closeOverlays();
          setLocked(true);
        }}
      />

      {/* DESKTOP WORKSPACE */}
      <main
        ref={desktopAreaRef}
        id="desktop-area"
        onContextMenu={handleDesktopContextMenu}
        className="relative flex-1 overflow-hidden"
      >
        <DesktopIcons
          icons={desktopIcons}
          iconColors={iconColors}
          onOpenApp={openApp}
          onMoveIcon={(id, x, y) =>
            setDesktopIcons((prev) =>
              prev.map((ico) => (ico.id === id ? { ...ico, x, y } : ico))
            )
          }
          onOpenIconSettings={openIconColorSettings}
          onShowContextMenu={showContextMenu}
        />

        <DesktopWidgets
          widgets={widgets}
          clockWithSeconds={clockWithSeconds}
          firewallActive={firewallActive}
          cpuLoad={cpuHistory[cpuHistory.length - 1] ?? 19}
          notesText={notesText}
          onChangeNotes={setNotesText}
          onHideWidget={(id) =>
            setWidgets((prev) =>
              prev.map((w) => (w.id === id ? { ...w, visible: false } : w))
            )
          }
          onMoveWidget={(id, x, y) =>
            setWidgets((prev) =>
              prev.map((w) => (w.id === id ? { ...w, x, y } : w))
            )
          }
        />

        {/* Windows Layer */}
        <div id="windows-layer" className="absolute inset-0 z-20 pointer-events-none">
          {windows.map((win) => (
            <WindowFrame
              key={win.id}
              win={win}
              iconColors={iconColors}
              isFocused={win.id === focusedWindowId}
              onFocus={focusWindow}
              onClose={closeWindow}
              onMinimize={toggleMinimize}
              onMaximize={toggleMaximize}
              onSnap={snapWindow}
              onUpdateGeometry={updateWindowGeometry}
            >
              {win.appId === 'files' && (
                <WryxOSFilesApp
                  filesMap={filesMap}
                  currentPath={filesPath}
                  selectedFile={selectedFile}
                  statusMsg={filesStatusMsg}
                  iconColors={iconColors}
                  onNavigate={(p) => {
                    setFilesPath(p);
                    setSelectedFile(null);
                  }}
                  onSelectFile={setSelectedFile}
                  onCreateFolder={handleCreateFolder}
                  onRenameItem={handleRenameItem}
                  onDeleteItem={handleDeleteItem}
                  onShowContextMenu={showContextMenu}
                />
              )}
              {win.appId === 'terminal' && (
                <WryxOSTerminalApp
                  tabs={terminalTabs}
                  activeTabId={activeTerminalTab}
                  onSelectTab={setActiveTerminalTab}
                  onAddTab={() => {
                    const id = `t${Date.now()}`;
                    setTerminalTabs((prev) => [
                      ...prev,
                      {
                        id,
                        title: `zsh — session ${prev.length + 1}`,
                        cwd: '/home/alex',
                        history: [],
                        lines: [{ type: 'ok', text: 'WryxOS Secure Shell initialized.' }],
                      },
                    ]);
                    setActiveTerminalTab(id);
                  }}
                  onRunCommand={runTerminalCommand}
                />
              )}
              {win.appId === 'cyber' && (
                <WryxOSCyberApp
                  firewallActive={firewallActive}
                  cyberLogs={cyberLogs}
                  onToggleFirewall={() => setFirewallActive((f) => !f)}
                  onRunAudit={async () => {
                    await new Promise((r) => setTimeout(r, 850));
                    setCyberLogs((prev) => [
                      {
                        time: new Date().toLocaleTimeString([], { hour12: false }),
                        level: 'PASS',
                        msg: 'Safe diagnostic completed: 0 threats, all ports nominal.',
                      },
                      ...prev,
                    ]);
                  }}
                />
              )}
              {win.appId === 'monitor' && (
                <WryxOSMonitorApp
                  cpuHistory={cpuHistory}
                  processes={processes}
                  onKillProcess={(pid) =>
                    setProcesses((prev) => prev.filter((p) => p.pid !== pid))
                  }
                  onRestoreProcesses={() => setProcesses(INITIAL_PROCESSES)}
                />
              )}
              {win.appId === 'settings' && (
                <WryxOSSettingsApp
                  activeCategory={settingsCat}
                  theme={theme}
                  iconColors={iconColors}
                  wallpaper={wallpaper}
                  customWallpaperUrl={customWallpaperUrl}
                  blurEnabled={blurEnabled}
                  matrixEnabled={matrixEnabled}
                  brightness={brightness}
                  wifi={wifi}
                  bluetooth={bluetooth}
                  airplane={airplane}
                  firewallActive={firewallActive}
                  dnd={dnd}
                  widgets={widgets}
                  onSelectCategory={setSettingsCat}
                  onSetTheme={setTheme}
                  onSetIconPreset={handleSetIconPreset}
                  onSetCustomIconHex={handleSetCustomIconHex}
                  onSetAppIconColor={handleSetAppIconColor}
                  onResetAppIconColor={handleResetAppIconColor}
                  onResetAllIconColors={handleResetAllIconColors}
                  onToggleBlur={() => setBlurEnabled((b) => !b)}
                  onToggleMatrix={() => setMatrixEnabled((m) => !m)}
                  onSelectWallpaper={(key) => {
                    setCustomWallpaperUrl(null);
                    setWallpaper(key);
                  }}
                  onTriggerCustomWallpaper={() => customWpInputRef.current?.click()}
                  onChangeBrightness={setBrightness}
                  onToggleSetting={(key) => {
                    if (key === 'wifi') setWifi((v) => !v);
                    else if (key === 'bluetooth') setBluetooth((v) => !v);
                    else if (key === 'airplane') setAirplane((v) => !v);
                    else if (key === 'firewallActive') setFirewallActive((v) => !v);
                    else if (key === 'dnd') setDnd((v) => !v);
                  }}
                  onToggleWidget={(id) =>
                    setWidgets((prev) =>
                      prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w))
                    )
                  }
                />
              )}
              {win.appId === 'browser' && <WryxOSBrowserApp />}
              {win.appId === 'store' && (
                <WryxOSStoreApp
                  apps={storeApps}
                  onToggleInstall={(id) =>
                    setStoreApps((prev) =>
                      prev.map((a) => (a.id === id ? { ...a, installed: !a.installed } : a))
                    )
                  }
                />
              )}
              {win.appId === 'mail' && <WryxOSMailApp />}
              {win.appId === 'calendar' && <WryxOSCalendarApp />}
              {win.appId === 'photos' && (
                <WryxOSPhotosApp
                  onSelectWallpaper={(key) => {
                    setCustomWallpaperUrl(null);
                    setWallpaper(key);
                  }}
                />
              )}
              {win.appId === 'music' && <WryxOSMusicApp />}
            </WindowFrame>
          ))}
        </div>
      </main>

      {/* FLOATING BOTTOM DOCK */}
      <BottomDock
        windows={windows}
        iconColors={iconColors}
        onOpenApp={openApp}
        onCloseWindow={closeWindow}
        onOpenIconSettings={openIconColorSettings}
        onShowContextMenu={showContextMenu}
      />

      {/* OVERLAYS */}
      <LauncherOverlay
        open={launcherOpen}
        iconColors={iconColors}
        recentFiles={(filesMap['/home/alex'] || []).slice(4)}
        onClose={() => setLauncherOpen(false)}
        onOpenApp={openApp}
        onOpenRecentFile={(file) => {
          setSelectedFile(file);
          openApp('files', '/home/alex');
        }}
        onRunQuickCmd={(cmd) => {
          openApp('terminal');
          runTerminalCommand(activeTerminalTab, cmd);
        }}
        onOpenLock={() => {
          closeOverlays();
          setLocked(true);
        }}
      />

      <ControlCenter
        open={controlCenterOpen}
        theme={theme}
        iconColors={iconColors}
        wifi={wifi}
        bluetooth={bluetooth}
        airplane={airplane}
        dnd={dnd}
        brightness={brightness}
        volume={volume}
        onToggleKey={(key) => {
          if (key === 'wifi') setWifi((v) => !v);
          else if (key === 'bluetooth') setBluetooth((v) => !v);
          else if (key === 'airplane') setAirplane((v) => !v);
          else if (key === 'dnd') setDnd((v) => !v);
        }}
        onSetTheme={setTheme}
        onSetIconPreset={handleSetIconPreset}
        onOpenIconSettings={openIconColorSettings}
        onChangeBrightness={setBrightness}
        onChangeVolume={setVolume}
      />

      <NotificationCenter
        open={notificationsOpen}
        dnd={dnd}
        notifications={notifications}
        onToggleDnd={() => setDnd((d) => !d)}
        onClearAll={() => setNotifications([])}
      />

      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />

      <AltTabOverlay
        open={altTabOpen}
        iconColors={iconColors}
        windows={windows}
        focusedWindowId={focusedWindowId}
      />

      <LockScreen locked={locked} time24={lockTime24} onUnlock={() => setLocked(false)} />

      <input
        ref={customWpInputRef}
        type="file"
        accept="image/*"
        onChange={handleCustomWallpaperFile}
        hidden
      />
    </div>
  );
}
