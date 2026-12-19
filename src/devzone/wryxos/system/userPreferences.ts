import { readStoredJson, writeStoredJson } from './store';

const USER_PREFS_KEY = 'wryxos-user-preferences-v1';
export const USER_PREFERENCES_CHANGED_EVENT = 'wryxos:preferences-changed';

export interface KeyboardShortcut {
  action: string;
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export interface ThemeConfig {
  mode: 'dark' | 'light' | 'system';
  accentColor: 'purple' | 'blue' | 'teal' | 'amber' | 'rose';
  scrimLevel: 'subtle' | 'deep';
  fontScale: number;
}

export interface DesktopConfig {
  wallpaper: string | null;
  wallpaperMode: 'fill' | 'fit' | 'stretch' | 'center' | 'tile';
  showDesktopIcons: boolean;
  iconSize: 'small' | 'medium' | 'large';
  dockPosition: 'bottom' | 'top' | 'left' | 'right';
  dockAutoHide: boolean;
  dockIconSize: number;
}

export interface WindowConfig {
  defaultWidth: number;
  defaultHeight: number;
  rememberPositions: boolean;
  rememberSizes: boolean;
  snapToGrid: boolean;
  gridSize: number;
  animationsEnabled: boolean;
  reduceMotion: boolean;
}

export interface FileManagerConfig {
  defaultView: 'grid' | 'list';
  defaultSort: 'name' | 'size' | 'modified' | 'type';
  defaultSortDirection: 'asc' | 'desc';
  showHiddenFiles: boolean;
  showFileExtensions: boolean;
  previewEnabled: boolean;
  singleClickOpen: boolean;
}

export interface TerminalConfig {
  fontSize: number;
  fontFamily: string;
  cursorStyle: 'block' | 'underline' | 'bar';
  cursorBlink: boolean,
  scrollbackLines: number,
  theme: 'dark' | 'light' | 'system';
  shell: 'bash' | 'zsh' | 'fish' | 'wryxterm';
}

export interface NotificationConfig {
  enabled: boolean;
  showToasts: boolean;
  toastDuration: number;
  soundEnabled: boolean;
  soundUrl: string | null;
  categories: Record<string, boolean>;
}

export interface PrivacyConfig {
  telemetryEnabled: boolean;
  crashReporting: boolean;
  autoUpdateCheck: boolean;
  shareUsageStats: boolean;
}

export interface AccessibilityConfig {
  highContrast: boolean;
  largeText: boolean;
  screenReaderOptimized: boolean;
  focusIndicator: boolean;
  reducedMotion: boolean;
}

export interface UserPreferences {
  // Version for migration
  version: number;

  // Theme & Appearance
  theme: ThemeConfig;
  desktop: DesktopConfig;

  // Window Management
  windows: WindowConfig;

  // File Manager
  fileManager: FileManagerConfig;

  // Terminal
  terminal: TerminalConfig;

  // Notifications
  notifications: NotificationConfig;

  // Privacy
  privacy: PrivacyConfig;

  // Accessibility
  accessibility: AccessibilityConfig;

  // Keyboard Shortcuts
  shortcuts: KeyboardShortcut[];

  // Custom per-app settings
  appSettings: Record<string, Record<string, unknown>>;

  // Last updated
  updatedAt: number;
}

const DEFAULT_SHORTCUTS: KeyboardShortcut[] = [
  { action: 'open_terminal', key: 't', ctrl: true, alt: true },
  { action: 'open_file_manager', key: 'e', ctrl: true, meta: true },
  { action: 'open_code_editor', key: 'k', ctrl: true },
  { action: 'open_settings', key: ',', ctrl: true },
  { action: 'new_folder', key: 'n', ctrl: true, shift: true },
  { action: 'toggle_fullscreen', key: 'F11' },
  { action: 'close_window', key: 'w', ctrl: true },
  { action: 'minimize_window', key: 'm', ctrl: true },
  { action: 'maximize_window', key: 'm', ctrl: true, shift: true },
  { action: 'focus_next_window', key: 'Tab', ctrl: true },
  { action: 'focus_previous_window', key: 'Tab', ctrl: true, shift: true },
  { action: 'open_run_dialog', key: 'r', ctrl: true, meta: true },
  { action: 'open_search', key: 'f', ctrl: true },
  { action: 'refresh', key: 'r', ctrl: true },
  { action: 'cut', key: 'x', ctrl: true },
  { action: 'copy', key: 'c', ctrl: true },
  { action: 'paste', key: 'v', ctrl: true },
  { action: 'undo', key: 'z', ctrl: true },
  { action: 'redo', key: 'z', ctrl: true, shift: true },
  { action: 'select_all', key: 'a', ctrl: true },
  { action: 'find', key: 'f', ctrl: true },
  { action: 'rename', key: 'F2' },
  { action: 'delete', key: 'Delete' },
  { action: 'properties', key: 'Enter', ctrl: true, shift: true },
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  version: 1,
  theme: {
    mode: 'dark',
    accentColor: 'purple',
    scrimLevel: 'subtle',
    fontScale: 1.0,
  },
  desktop: {
    wallpaper: null,
    wallpaperMode: 'fill',
    showDesktopIcons: true,
    iconSize: 'medium',
    dockPosition: 'bottom',
    dockAutoHide: false,
    dockIconSize: 48,
  },
  windows: {
    defaultWidth: 900,
    defaultHeight: 600,
    rememberPositions: true,
    rememberSizes: true,
    snapToGrid: true,
    gridSize: 20,
    animationsEnabled: true,
    reduceMotion: false,
  },
  fileManager: {
    defaultView: 'grid',
    defaultSort: 'name',
    defaultSortDirection: 'asc',
    showHiddenFiles: false,
    showFileExtensions: true,
    previewEnabled: true,
    singleClickOpen: false,
  },
  terminal: {
    fontSize: 13,
    fontFamily: '"Reddit Mono", "JetBrains Mono", "Fira Code", monospace',
    cursorStyle: 'block',
    cursorBlink: true,
    scrollbackLines: 1000,
    theme: 'dark',
    shell: 'wryxterm',
  },
  notifications: {
    enabled: true,
    showToasts: true,
    toastDuration: 8000,
    soundEnabled: false,
    soundUrl: null,
    categories: {
      system: true,
      application: true,
      package: true,
      security: true,
      network: true,
      storage: true,
      recovery: true,
      update: true,
      user: true,
    },
  },
  privacy: {
    telemetryEnabled: false,
    crashReporting: false,
    autoUpdateCheck: true,
    shareUsageStats: false,
  },
  accessibility: {
    highContrast: false,
    largeText: false,
    screenReaderOptimized: false,
    focusIndicator: true,
    reducedMotion: false,
  },
  shortcuts: DEFAULT_SHORTCUTS,
  appSettings: {},
  updatedAt: Date.now(),
};

let preferencesCache: UserPreferences | null = null;

function emitPreferencesChanged(preferences: UserPreferences): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(USER_PREFERENCES_CHANGED_EVENT, { detail: preferences }));
}

/** Subscribe to preference changes made through this module. */
export function onPreferencesChanged(listener: (preferences: UserPreferences) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    listener((event as CustomEvent<UserPreferences>).detail);
  };
  window.addEventListener(USER_PREFERENCES_CHANGED_EVENT, handler);
  return () => window.removeEventListener(USER_PREFERENCES_CHANGED_EVENT, handler);
}

/** Reset the user preferences module state (for testing only). */
export function __resetUserPreferencesForTests(): void {
  preferencesCache = null;
}

export function getUserPreferences(): UserPreferences {
  if (preferencesCache) return preferencesCache;

  const stored = readStoredJson<Partial<UserPreferences>>(USER_PREFS_KEY, {});
  // Deep merge with defaults
  const merged = deepMerge(DEFAULT_PREFERENCES, stored);
  merged.updatedAt = stored.updatedAt ?? Date.now();
  preferencesCache = merged;
  return merged;
}

export function saveUserPreferences(patch: Partial<UserPreferences>): UserPreferences {
  const current = getUserPreferences();
  const next = deepMerge(current, patch);
  next.updatedAt = Date.now();
  next.version = DEFAULT_PREFERENCES.version;
  writeStoredJson(USER_PREFS_KEY, next);
  preferencesCache = next;
  emitPreferencesChanged(next);
  return next;
}

export function resetUserPreferences(): UserPreferences {
  const prefs = { ...DEFAULT_PREFERENCES, updatedAt: Date.now() };
  writeStoredJson(USER_PREFS_KEY, prefs);
  preferencesCache = prefs;
  emitPreferencesChanged(prefs);
  return prefs;
}

export function getShortcut(action: string): KeyboardShortcut | undefined {
  return getUserPreferences().shortcuts.find((s) => s.action === action);
}

export function setShortcut(action: string, shortcut: Partial<KeyboardShortcut>): void {
  const prefs = getUserPreferences();
  const existingIndex = prefs.shortcuts.findIndex((s) => s.action === action);
  if (existingIndex >= 0) {
    prefs.shortcuts[existingIndex] = { ...prefs.shortcuts[existingIndex], ...shortcut, action };
  } else {
    prefs.shortcuts.push({ action, key: shortcut.key || '', ...shortcut });
  }
  saveUserPreferences({ shortcuts: prefs.shortcuts });
}

export function resetShortcut(action: string): void {
  const prefs = getUserPreferences();
  const defaultShortcut = DEFAULT_SHORTCUTS.find((s) => s.action === action);
  if (defaultShortcut) {
    const existingIndex = prefs.shortcuts.findIndex((s) => s.action === action);
    if (existingIndex >= 0) {
      prefs.shortcuts[existingIndex] = { ...defaultShortcut };
    } else {
      prefs.shortcuts.push({ ...defaultShortcut });
    }
    saveUserPreferences({ shortcuts: prefs.shortcuts });
  }
}

export function resetAllShortcuts(): void {
  saveUserPreferences({ shortcuts: DEFAULT_SHORTCUTS });
}

export function getAppSetting(appId: string, key: string): unknown {
  return getUserPreferences().appSettings[appId]?.[key];
}

export function setAppSetting(appId: string, key: string, value: unknown): void {
  const prefs = getUserPreferences();
  if (!prefs.appSettings[appId]) prefs.appSettings[appId] = {};
  prefs.appSettings[appId][key] = value;
  saveUserPreferences({ appSettings: prefs.appSettings });
}

export function removeAppSetting(appId: string, key: string): void {
  const prefs = getUserPreferences();
  if (prefs.appSettings[appId]) {
    delete prefs.appSettings[appId][key];
    if (Object.keys(prefs.appSettings[appId]).length === 0) {
      delete prefs.appSettings[appId];
    }
    saveUserPreferences({ appSettings: prefs.appSettings });
  }
}

export function exportPreferences(): string {
  return JSON.stringify(getUserPreferences(), null, 2);
}

export function importPreferences(json: string): UserPreferences {
  try {
    const imported = JSON.parse(json) as Partial<UserPreferences>;
    const merged = deepMerge(DEFAULT_PREFERENCES, imported);
    merged.updatedAt = Date.now();
    merged.version = DEFAULT_PREFERENCES.version;
    writeStoredJson(USER_PREFS_KEY, merged);
    preferencesCache = merged;
    emitPreferencesChanged(merged);
    return merged;
  } catch (error) {
    throw new Error(`Failed to import preferences: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function deepMerge<T extends Record<string, any>>(target: T, source: Partial<T>): T {
  // Deep clone target to avoid mutating the original (e.g., DEFAULT_PREFERENCES)
  const result = deepClone(target);
  for (const key of Object.keys(source) as Array<keyof T>) {
    const sourceValue = source[key];
    const targetValue = target[key];
    if (sourceValue && typeof sourceValue === 'object' && !Array.isArray(sourceValue) &&
        targetValue && typeof targetValue === 'object' && !Array.isArray(targetValue)) {
      (result as any)[key] = deepMerge(targetValue, sourceValue);
    } else if (sourceValue !== undefined) {
      // Clone arrays to avoid mutating defaults
      (result as any)[key] = Array.isArray(sourceValue) ? [...sourceValue] : sourceValue;
    }
  }
  return result;
}

function deepClone<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(deepClone) as any;
  const cloned: any = {};
  for (const key of Object.keys(value)) {
    cloned[key] = deepClone((value as any)[key]);
  }
  return cloned;
}