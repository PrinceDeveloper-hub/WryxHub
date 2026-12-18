//! WryxPKG unified application-manager service.
//!
//! Coordinates the existing WryxOS package manager (`packages.ts`) and the
//! Ubuntu APT bridge (`linuxPackages.ts`) without duplicating either: it keeps
//! a single honest lifecycle queue, persistent installation history and a view
//! model that labels every item by origin (`WryxOS` vs `Linux / Ubuntu`).
//! Nothing here simulates progress or success.

import { PackageLifecycleStage, PackageInfo } from './packages';
import { readStoredJson, writeStoredJson } from './store';

export type PkgOrigin = 'wryxos' | 'linux';

export type PkgAction = 'install' | 'update' | 'remove' | 'upgrade' | 'update_index' | 'clean_cache';

export interface WryxPkgSettings {
  /** Ask before any Ubuntu package change or APT maintenance action. */
  confirmLinuxChanges: boolean;
  /** Check the WryxOS catalog for updates when WryxPKG opens (no polling). */
  checkWryxosUpdatesOnOpen: boolean;
}

const SETTINGS_KEY = 'wryxos-wryxpkg-settings-v1';
const HISTORY_KEY = 'wryxos-pkg-history-v1';
const HISTORY_LIMIT = 100;
const MAX_LOG_ENTRIES = 20;
const MAX_LOG_LENGTH = 4000;

const DEFAULT_SETTINGS: WryxPkgSettings = {
  confirmLinuxChanges: true,
  checkWryxosUpdatesOnOpen: false,
};

export function getWryxPkgSettings(): WryxPkgSettings {
  const stored = readStoredJson<Partial<WryxPkgSettings>>(SETTINGS_KEY, {});
  return {
    confirmLinuxChanges:
      typeof stored.confirmLinuxChanges === 'boolean'
        ? stored.confirmLinuxChanges
        : DEFAULT_SETTINGS.confirmLinuxChanges,
    checkWryxosUpdatesOnOpen:
      typeof stored.checkWryxosUpdatesOnOpen === 'boolean'
        ? stored.checkWryxosUpdatesOnOpen
        : DEFAULT_SETTINGS.checkWryxosUpdatesOnOpen,
  };
}

export function saveWryxPkgSettings(patch: Partial<WryxPkgSettings>): WryxPkgSettings {
  const current = getWryxPkgSettings();
  const next: WryxPkgSettings = {
    confirmLinuxChanges:
      patch.confirmLinuxChanges === undefined ? current.confirmLinuxChanges : patch.confirmLinuxChanges === true,
    checkWryxosUpdatesOnOpen:
      patch.checkWryxosUpdatesOnOpen === undefined
        ? current.checkWryxosUpdatesOnOpen
        : patch.checkWryxosUpdatesOnOpen === true,
  };
  writeStoredJson(SETTINGS_KEY, next);
  return next;
}

export function pkgOriginLabel(origin: PkgOrigin): 'WryxOS' | 'Linux / Ubuntu' {
  return origin === 'wryxos' ? 'WryxOS' : 'Linux / Ubuntu';
}

export interface PkgHistoryEntry {
  id: string;
  origin: PkgOrigin;
  packageId: string;
  name: string;
  action: PkgAction;
  version?: string;
  result: 'Completed' | 'Failed' | 'Cancelled';
  error?: string;
  timestamp: number;
  durationMs: number;
  source: string;
  distro?: string;
  logs: string[];
}

export interface NewPkgHistoryEntry {
  origin: PkgOrigin;
  packageId: string;
  name: string;
  action: PkgAction;
  version?: string;
  result: PkgHistoryEntry['result'];
  error?: string;
  timestamp: number;
  durationMs: number;
  source: string;
  distro?: string;
  logs?: string[];
}

export function sanitizePkgLogs(logs: unknown): string[] {
  if (!Array.isArray(logs)) return [];
  const result: string[] = [];
  for (const entry of logs) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    result.push(trimmed.length > MAX_LOG_LENGTH ? trimmed.slice(-MAX_LOG_LENGTH) : trimmed);
  }
  return result.slice(-MAX_LOG_ENTRIES);
}

const PKG_ORIGINS: readonly PkgOrigin[] = ['wryxos', 'linux'];
const PKG_ACTIONS: readonly PkgAction[] = ['install', 'update', 'remove', 'upgrade', 'update_index', 'clean_cache'];
const PKG_RESULTS: readonly PkgHistoryEntry['result'][] = ['Completed', 'Failed', 'Cancelled'];

function sanitizeHistoryEntry(raw: unknown): PkgHistoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;
  if (typeof entry.id !== 'string' || !entry.id) return null;
  if (typeof entry.origin !== 'string' || !(PKG_ORIGINS as readonly string[]).includes(entry.origin)) return null;
  if (typeof entry.packageId !== 'string' || !entry.packageId) return null;
  if (typeof entry.name !== 'string' || !entry.name) return null;
  if (typeof entry.action !== 'string' || !(PKG_ACTIONS as readonly string[]).includes(entry.action)) return null;
  if (typeof entry.result !== 'string' || !(PKG_RESULTS as readonly string[]).includes(entry.result)) return null;
  if (typeof entry.timestamp !== 'number' || !Number.isFinite(entry.timestamp)) return null;
  return {
    id: entry.id,
    origin: entry.origin as PkgOrigin,
    packageId: entry.packageId,
    name: entry.name,
    action: entry.action as PkgAction,
    version: typeof entry.version === 'string' ? entry.version : undefined,
    result: entry.result as PkgHistoryEntry['result'],
    error: typeof entry.error === 'string' ? entry.error.slice(0, 2000) : undefined,
    timestamp: entry.timestamp,
    durationMs:
      typeof entry.durationMs === 'number' && Number.isFinite(entry.durationMs) && entry.durationMs >= 0
        ? entry.durationMs
        : 0,
    source: typeof entry.source === 'string' ? entry.source.slice(0, 300) : 'Unknown source',
    distro: typeof entry.distro === 'string' ? entry.distro : undefined,
    logs: sanitizePkgLogs(entry.logs),
  };
}

export function getPkgHistory(): PkgHistoryEntry[] {
  const stored = readStoredJson<unknown>(HISTORY_KEY, []);
  if (!Array.isArray(stored)) return [];
  const entries: PkgHistoryEntry[] = [];
  for (const raw of stored) {
    const entry = sanitizeHistoryEntry(raw);
    if (entry) entries.push(entry);
  }
  return entries.sort((a, b) => b.timestamp - a.timestamp).slice(0, HISTORY_LIMIT);
}

function appendPkgHistory(entry: NewPkgHistoryEntry): PkgHistoryEntry {
  const saved: PkgHistoryEntry = {
    ...entry,
    id: `hist-${entry.timestamp}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: entry.timestamp,
    durationMs: Math.max(0, Math.round(entry.durationMs)),
    logs: sanitizePkgLogs(entry.logs),
  };
  const next = [saved, ...getPkgHistory()].slice(0, HISTORY_LIMIT);
  writeStoredJson(HISTORY_KEY, next);
  return saved;
}

export function clearPkgHistory(): void {
  writeStoredJson(HISTORY_KEY, []);
  notifyQueueListeners();
}

// ---------------------------------------------------------------------------
// Launcher hand-off (desktop Applications menu -> WryxPKG runtime window)
// ---------------------------------------------------------------------------

let pendingWryxosLaunch: string | null = null;
const wryxosLaunchListeners = new Set<(appId: string) => void>();

/** Ask WryxPKG to launch an installed WryxOS application in its runtime window. */
export function requestWryxosAppLaunch(appId: string): void {
  if (typeof appId !== 'string' || !appId) return;
  pendingWryxosLaunch = appId;
  for (const listener of wryxosLaunchListeners) {
    try {
      listener(appId);
    } catch {
      // A listener failure must not break the launcher.
    }
  }
}

/** Read and clear a pending launch request (used when WryxPKG mounts). */
export function consumePendingWryxosAppLaunch(): string | null {
  const id = pendingWryxosLaunch;
  pendingWryxosLaunch = null;
  return id;
}

export function subscribeWryxosAppLaunch(listener: (appId: string) => void): () => void {
  wryxosLaunchListeners.add(listener);
  return () => {
    wryxosLaunchListeners.delete(listener);
  };
}

export function resetWryxosLaunchForTests(): void {
  pendingWryxosLaunch = null;
  wryxosLaunchListeners.clear();
}

// ---------------------------------------------------------------------------
// Installation queue (in-memory; real lifecycle stages only)
// ---------------------------------------------------------------------------

export interface PkgQueueRunContext {
  setStage: (stage: PackageLifecycleStage, detail?: string) => void;
  signal: AbortSignal;
}

export interface PkgQueueRunResult {
  ok: boolean;
  /** True only when the operation confirmed nothing changed. */
  cancelled?: boolean;
  version?: string;
  error?: string;
  logs?: string[];
}

export interface EnqueuePkgTaskInput {
  origin: PkgOrigin;
  packageId: string;
  name: string;
  action: PkgAction;
  version?: string;
  distro?: string;
  source: string;
  run: (context: PkgQueueRunContext) => Promise<PkgQueueRunResult>;
  /** Called once the task reaches a terminal stage (after history is written). */
  onSettled?: (task: PkgQueueTask) => void;
}

export interface PkgQueueTask {
  id: string;
  origin: PkgOrigin;
  packageId: string;
  name: string;
  action: PkgAction;
  version?: string;
  distro?: string;
  source: string;
  stage: PackageLifecycleStage;
  detail?: string;
  queuedAt: number;
  startedAt?: number;
  finishedAt?: number;
  durationMs?: number;
  logs: string[];
  error?: string;
  cancelRequested: boolean;
}

const TERMINAL_STAGES: readonly PackageLifecycleStage[] = ['Completed', 'Failed', 'Cancelled'];

export function isTerminalPackageStage(stage: PackageLifecycleStage): boolean {
  return TERMINAL_STAGES.includes(stage);
}

const queueTasks: PkgQueueTask[] = [];
const queueInputs = new Map<string, EnqueuePkgTaskInput>();
const queueListeners = new Set<() => void>();
let activeTaskId: string | null = null;
let activeAbort: AbortController | null = null;
let taskCounter = 0;

function notifyQueueListeners(): void {
  for (const listener of queueListeners) {
    try {
      listener();
    } catch {
      // A subscriber failure must not break the queue.
    }
  }
}

export function subscribePkgQueue(listener: () => void): () => void {
  queueListeners.add(listener);
  return () => {
    queueListeners.delete(listener);
  };
}

export function getPkgQueueTasks(): PkgQueueTask[] {
  return queueTasks.map((task) => ({ ...task, logs: [...task.logs] }));
}

export function enqueuePkgTask(input: EnqueuePkgTaskInput): string {
  taskCounter += 1;
  const id = `pkgq-${Date.now()}-${taskCounter}`;
  const task: PkgQueueTask = {
    id,
    origin: input.origin,
    packageId: input.packageId,
    name: input.name,
    action: input.action,
    version: input.version,
    distro: input.distro,
    source: input.source,
    stage: 'Waiting',
    detail: 'Queued',
    queuedAt: Date.now(),
    logs: [],
    cancelRequested: false,
  };
  queueTasks.push(task);
  queueInputs.set(id, input);
  notifyQueueListeners();
  void pumpPkgQueue();
  return id;
}

function patchQueueTask(id: string, patch: Partial<PkgQueueTask>): void {
  const index = queueTasks.findIndex((task) => task.id === id);
  if (index === -1) return;
  queueTasks[index] = {
    ...queueTasks[index],
    ...patch,
    logs: patch.logs ? [...patch.logs] : queueTasks[index].logs,
  };
  notifyQueueListeners();
}

async function pumpPkgQueue(): Promise<void> {
  if (activeTaskId) return;
  const next = queueTasks.find((task) => task.stage === 'Waiting');
  if (!next) return;
  const input = queueInputs.get(next.id);
  if (!input) {
    patchQueueTask(next.id, {
      stage: 'Failed',
      detail: 'Queue entry lost its operation',
      error: 'Operation is no longer available',
      finishedAt: Date.now(),
    });
    void pumpPkgQueue();
    return;
  }

  activeTaskId = next.id;
  const controller = new AbortController();
  activeAbort = controller;
  const startedAt = Date.now();
  patchQueueTask(next.id, { stage: 'Preparing', detail: 'Starting operation', startedAt });

  let result: PkgQueueRunResult;
  try {
    result = await input.run({
      signal: controller.signal,
      setStage: (stage, detail) => {
        const current = queueTasks.find((task) => task.id === next.id);
        // Terminal stages are derived only from the returned operation result
        // after history is recorded; terminal setStage calls are ignored.
        if (!current || isTerminalPackageStage(current.stage) || isTerminalPackageStage(stage)) return;
        patchQueueTask(next.id, {
          stage,
          detail,
        });
      },
    });
  } catch (error) {
    result = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    // Release closures (including any transient one-time password) immediately.
    queueInputs.delete(next.id);
  }

  const current = queueTasks.find((task) => task.id === next.id);
  const finishedAt = current?.finishedAt ?? Date.now();
  const stage: PackageLifecycleStage = result.ok
    ? 'Completed'
    : result.cancelled
      ? 'Cancelled'
      : 'Failed';
  const logs = sanitizePkgLogs(result.logs);
  const error = result.ok ? undefined : result.error ?? (result.cancelled ? 'Cancelled' : 'Operation failed');
  const version = result.version ?? input.version;

  patchQueueTask(next.id, {
    stage,
    version,
    detail:
      stage === 'Completed'
        ? input.action === 'remove'
          ? 'Removed'
          : 'Completed'
        : stage === 'Cancelled'
          ? 'Cancelled'
          : error,
    finishedAt,
    durationMs: Math.max(0, finishedAt - startedAt),
    logs,
    error,
    cancelRequested: false,
  });

  appendPkgHistory({
    origin: input.origin,
    packageId: input.packageId,
    name: input.name,
    action: input.action,
    version,
    result: stage === 'Completed' ? 'Completed' : stage === 'Cancelled' ? 'Cancelled' : 'Failed',
    error,
    timestamp: finishedAt,
    durationMs: Math.max(0, finishedAt - startedAt),
    source: input.source,
    distro: input.distro,
    logs,
  });

  const settled = queueTasks.find((task) => task.id === next.id);
  if (settled) {
    try {
      input.onSettled?.({ ...settled, logs: [...settled.logs] });
    } catch {
      // Settled callbacks are best-effort refresh hooks.
    }
  }

  activeTaskId = null;
  activeAbort = null;
  notifyQueueListeners();
  void pumpPkgQueue();
}

/**
 * Cancel a queued or running task. A Waiting task is cancelled immediately.
 * A running WryxOS install stops at its next safe boundary; a running APT
 * command is never treated as stopped while apt-get is still executing.
 */
export function cancelPkgTask(id: string): boolean {
  const task = queueTasks.find((entry) => entry.id === id);
  if (!task || isTerminalPackageStage(task.stage)) return false;

  if (task.stage === 'Waiting') {
    const input = queueInputs.get(id);
    queueInputs.delete(id);
    const now = Date.now();
    patchQueueTask(id, {
      stage: 'Cancelled',
      detail: 'Cancelled before start',
      finishedAt: now,
      durationMs: 0,
      error: 'Cancelled before start',
      cancelRequested: false,
    });
    if (input) {
      appendPkgHistory({
        origin: input.origin,
        packageId: input.packageId,
        name: input.name,
        action: input.action,
        version: input.version,
        result: 'Cancelled',
        error: 'Cancelled before start',
        timestamp: now,
        durationMs: 0,
        source: input.source,
        distro: input.distro,
      });
      try {
        input.onSettled?.({ ...queueTasks.find((entry) => entry.id === id)! });
      } catch {
        // Best-effort hook.
      }
    }
    notifyQueueListeners();
    return true;
  }

  if (id === activeTaskId) {
    activeAbort?.abort();
    patchQueueTask(id, {
      cancelRequested: true,
      detail:
        task.origin === 'linux'
          ? 'Stop requested — if apt-get already started it must finish before the real result is recorded'
          : 'Cancellation requested — stopping at the next safe boundary',
    });
    return true;
  }
  return false;
}

/** Remove terminal queue entries from the visible list (history is kept). */
export function clearFinishedQueueTasks(): void {
  for (let index = queueTasks.length - 1; index >= 0; index -= 1) {
    const task = queueTasks[index];
    if (isTerminalPackageStage(task.stage) && task.id !== activeTaskId) {
      queueInputs.delete(task.id);
      queueTasks.splice(index, 1);
    }
  }
  notifyQueueListeners();
}

/** Drop every queue entry without touching history (used by tests). */
export function resetPkgQueueForTests(): void {
  queueTasks.length = 0;
  queueInputs.clear();
  activeAbort?.abort();
  activeAbort = null;
  activeTaskId = null;
  taskCounter = 0;
  notifyQueueListeners();
}

// ---------------------------------------------------------------------------
// Unified installed library
// ---------------------------------------------------------------------------

export interface LinuxInstalledRecord {
  distro: string;
  name: string;
  version: string;
  architecture: string;
  summary: string;
}

export interface UnifiedInstalledItem {
  key: string;
  origin: PkgOrigin;
  originLabel: 'WryxOS' | 'Linux / Ubuntu';
  packageId: string;
  name: string;
  version: string;
  description: string;
  icon: string;
  category: string;
  source: string;
  /** Known for WryxOS installs; dpkg does not record a reliable install time. */
  installedAt?: number;
  updatedAt?: number;
  enabled: boolean;
  verified?: boolean;
  distro?: string;
  architecture?: string;
  canLaunchFromWryxos: boolean;
}

const LINUX_CATEGORY_ICON_HINTS: Array<[RegExp, string]> = [
  [/browser|firefox|chromium|web/i, 'public'],
  [/editor|vim|nano|emacs|code/i, 'edit'],
  [/terminal|shell|bash|zsh|tmux/i, 'terminal'],
  [/image|photo|gimp|inkscape|draw/i, 'image'],
  [/media|video|audio|music|vlc|player/i, 'play_circle'],
  [/game|steam/i, 'sports_esports'],
  [/lib|devel|dev|build|gcc|python|node/i, 'build'],
  [/office|libre|writer|calc/i, 'description'],
  [/network|curl|wget|ssh|ftp/i, 'lan'],
  [/font/i, 'text_fields'],
];

/** Pick a Material Symbols name for a Linux package, or `terminal` by default. */
export function linuxPackageIcon(name: string, summary = ''): string {
  const text = `${name} ${summary}`;
  for (const [pattern, icon] of LINUX_CATEGORY_ICON_HINTS) {
    if (pattern.test(text)) return icon;
  }
  return 'terminal';
}

/**
 * Merge installed WryxOS packages and discovered Ubuntu packages into one
 * list where origin is explicit and actions never mix ecosystems.
 */
export function buildUnifiedInstalledItems(
  wryxos: PackageInfo[],
  linux: LinuxInstalledRecord[],
): UnifiedInstalledItem[] {
  const items: UnifiedInstalledItem[] = [];
  const seenWryxos = new Set<string>();
  for (const pkg of wryxos) {
    const id = pkg.manifest.id;
    if (!id || seenWryxos.has(id)) continue;
    seenWryxos.add(id);
    items.push({
      key: `wryxos:${id}`,
      origin: 'wryxos',
      originLabel: 'WryxOS',
      packageId: id,
      name: pkg.manifest.name || id,
      version: pkg.manifest.version,
      description: pkg.manifest.description ?? '',
      icon: pkg.manifest.icon || 'apps',
      category: pkg.manifest.category ?? 'Other',
      source:
        pkg.manifest.repository === 'bundled://wryxos-pkg'
          ? 'Bundled WryxOS catalog'
          : pkg.manifest.repository ?? 'WryxOS package',
      installedAt: pkg.installedAt,
      updatedAt: pkg.updatedAt,
      enabled: pkg.enabled,
      verified: pkg.verified,
      canLaunchFromWryxos: pkg.manifest.type === 'react' || pkg.manifest.type === 'html',
    });
  }

  const seenLinux = new Set<string>();
  for (const pkg of linux) {
    if (!pkg.distro || !pkg.name) continue;
    const key = `linux:${pkg.distro}:${pkg.name}`;
    if (seenLinux.has(key)) continue;
    seenLinux.add(key);
    items.push({
      key,
      origin: 'linux',
      originLabel: 'Linux / Ubuntu',
      packageId: pkg.name,
      name: pkg.name,
      version: pkg.version,
      description: pkg.summary,
      icon: linuxPackageIcon(pkg.name, pkg.summary),
      category: 'Ubuntu APT',
      source: `Ubuntu APT · ${pkg.distro}`,
      installedAt: undefined,
      enabled: true,
      distro: pkg.distro,
      architecture: pkg.architecture,
      canLaunchFromWryxos: false,
    });
  }

  return items.sort((a, b) => {
    if (a.origin !== b.origin) return a.origin === 'wryxos' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

/** Human-readable byte size; returns `Unknown` when no finite value is known. */
export function formatPkgBytes(bytes: number | undefined | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return 'Unknown';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
