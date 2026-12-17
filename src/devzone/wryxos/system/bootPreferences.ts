//! WryxOS boot configuration and the persisted boot log.
//!
//! Boot preferences are validated on every read: a corrupt or out-of-range
//! entry is repaired to the documented default instead of blocking startup.
//! Everything here is browser-API tolerant so the module can be imported by
//! the boot screen, the boot manager and node-based tests.

export type BootMode = 'normal' | 'safe' | 'recovery' | 'developer' | 'linux';

export interface BootModeInfo {
  id: BootMode;
  label: string;
  shortLabel: string;
  description: string;
  icon: string;
  /** Safe/Recovery start only the essential service set. */
  essentialOnly: boolean;
  /** Mode needs the WryxBridge companion / WSL to reach its full feature set. */
  needsLinux: boolean;
}

/**
 * The WryxOS boot menu entries. Ubuntu, Kali and Windows are intentionally not
 * listed: they are not WryxOS boot targets. Linux distributions are connected
 * to from inside WryxOS (Linux Integration mode), never booted from this menu.
 */
export const BOOT_MODES: BootModeInfo[] = [
  {
    id: 'normal',
    label: 'Start WryxOS',
    shortLabel: 'Normal',
    description:
      'Full startup: KERNEXT core, WryxFS, every system service, installed applications and the WryxOS desktop.',
    icon: 'play_circle',
    essentialOnly: false,
    needsLinux: false,
  },
  {
    id: 'safe',
    label: 'WryxOS Safe Mode',
    shortLabel: 'Safe Mode',
    description:
      'Essential services only. Optional services, background monitoring and automatic application startup stay off so a broken configuration can be repaired.',
    icon: 'health_and_safety',
    essentialOnly: true,
    needsLinux: false,
  },
  {
    id: 'recovery',
    label: 'WryxOS Recovery',
    shortLabel: 'Recovery',
    description:
      'Inspect boot failures, verify filesystem metadata and configuration, restore a snapshot or export diagnostics. User files are never erased automatically.',
    icon: 'healing',
    essentialOnly: true,
    needsLinux: false,
  },
  {
    id: 'developer',
    label: 'WryxOS Developer Mode',
    shortLabel: 'Developer',
    description:
      'Verbose boot logging, environment diagnostics, developer utilities and an open WryxSH session for debugging the running system.',
    icon: 'code',
    essentialOnly: false,
    needsLinux: false,
  },
  {
    id: 'linux',
    label: 'WryxOS Linux Integration',
    shortLabel: 'Linux',
    description:
      'Start WryxOS and connect to Ubuntu or Kali through the WryxBridge companion. If no distribution is reachable, WryxOS continues in Native Mode.',
    icon: 'terminal',
    essentialOnly: false,
    needsLinux: true,
  },
];

export const BOOT_MODE_INFO: Record<BootMode, BootModeInfo> = BOOT_MODES.reduce(
  (accumulator, mode) => {
    accumulator[mode.id] = mode;
    return accumulator;
  },
  {} as Record<BootMode, BootModeInfo>,
);

export interface BootPreferences {
  defaultMode: BootMode;
  /** Seconds before the resolved default boots automatically. 0 waits for input. */
  timeoutSeconds: number;
  rememberLastMode: boolean;
  lastMode: BootMode | null;
  /** Keep verbose diagnostics in the boot log. */
  verbose: boolean;
}

export const DEFAULT_BOOT_PREFERENCES: BootPreferences = {
  defaultMode: 'normal',
  timeoutSeconds: 12,
  rememberLastMode: true,
  lastMode: null,
  verbose: false,
};

const PREFS_KEY = 'wryxos-boot-preferences-v1';
const LOG_KEY = 'wryxos-boot-log-v1';
const MAX_LOG_ENTRIES = 200;
export const MAX_BOOT_TIMEOUT_SECONDS = 60;

export type BootLogLevel = 'info' | 'ok' | 'warn' | 'error';

export interface BootLogEntry {
  timestamp: number;
  level: BootLogLevel;
  stage: string;
  message: string;
  mode?: BootMode;
  detail?: string;
}

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Storage can throw in private mode or when disabled by policy.
    return null;
  }
}

export function isBootMode(value: unknown): value is BootMode {
  return typeof value === 'string' && BOOT_MODES.some((mode) => mode.id === value);
}

/** Repair an untrusted boot configuration instead of trusting it blindly. */
export function sanitizeBootPreferences(raw: unknown): BootPreferences {
  const next: BootPreferences = { ...DEFAULT_BOOT_PREFERENCES };
  if (!raw || typeof raw !== 'object') return next;

  const source = raw as Record<string, unknown>;

  if (isBootMode(source.defaultMode)) next.defaultMode = source.defaultMode;
  if (isBootMode(source.lastMode)) next.lastMode = source.lastMode;

  if (typeof source.timeoutSeconds === 'number' && Number.isFinite(source.timeoutSeconds)) {
    next.timeoutSeconds = Math.max(
      0,
      Math.min(MAX_BOOT_TIMEOUT_SECONDS, Math.round(source.timeoutSeconds)),
    );
  }

  if (typeof source.rememberLastMode === 'boolean') {
    next.rememberLastMode = source.rememberLastMode;
  }
  if (typeof source.verbose === 'boolean') {
    next.verbose = source.verbose;
  }

  return next;
}

/** The mode that boots when the user does not pick one. */
export function resolveStartupMode(preferences: BootPreferences): BootMode {
  if (preferences.rememberLastMode && preferences.lastMode) return preferences.lastMode;
  return preferences.defaultMode;
}

export function loadBootPreferences(): BootPreferences {
  const store = browserStorage();
  if (!store) return { ...DEFAULT_BOOT_PREFERENCES };

  let raw: string | null = null;
  try {
    raw = store.getItem(PREFS_KEY);
  } catch {
    return { ...DEFAULT_BOOT_PREFERENCES };
  }
  if (!raw) return { ...DEFAULT_BOOT_PREFERENCES };

  try {
    return sanitizeBootPreferences(JSON.parse(raw) as unknown);
  } catch {
    appendBootLog({
      timestamp: Date.now(),
      level: 'warn',
      stage: 'boot_initializing',
      message: 'Boot configuration was corrupt and has been reset to defaults',
    });
    try {
      store.removeItem(PREFS_KEY);
    } catch {
      // Ignore: the sanitized defaults are used for this session.
    }
    return { ...DEFAULT_BOOT_PREFERENCES };
  }
}

export function saveBootPreferences(patch: Partial<BootPreferences>): BootPreferences {
  const next = sanitizeBootPreferences({ ...loadBootPreferences(), ...patch });
  const store = browserStorage();
  if (store) {
    try {
      store.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Persistence is best-effort; the in-memory value still applies.
    }
  }
  return next;
}

export function resetBootPreferences(): BootPreferences {
  const store = browserStorage();
  if (store) {
    try {
      store.removeItem(PREFS_KEY);
    } catch {
      // Ignore.
    }
  }
  return { ...DEFAULT_BOOT_PREFERENCES };
}

function isBootLogEntry(value: unknown): value is BootLogEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.timestamp === 'number' &&
    typeof entry.stage === 'string' &&
    typeof entry.message === 'string' &&
    (entry.level === 'info' ||
      entry.level === 'ok' ||
      entry.level === 'warn' ||
      entry.level === 'error')
  );
}

export function getBootLog(): BootLogEntry[] {
  const store = browserStorage();
  if (!store) return [];
  try {
    const raw = store.getItem(LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isBootLogEntry).slice(-MAX_LOG_ENTRIES);
  } catch {
    return [];
  }
}

export function appendBootLog(entry: BootLogEntry): void {
  const store = browserStorage();
  if (!store) return;
  try {
    const next = [...getBootLog(), entry].slice(-MAX_LOG_ENTRIES);
    store.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    // A full or unavailable quota must not break boot.
  }
}

export function clearBootLog(): void {
  const store = browserStorage();
  if (!store) return;
  try {
    store.removeItem(LOG_KEY);
  } catch {
    // Ignore.
  }
}
