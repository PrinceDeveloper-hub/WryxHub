//! WryxPKG — unified WryxOS + Ubuntu APT application manager window.
//!
//! The window wires the existing WryxOS package manager (`packages.ts`) and the
//! allowlisted Ubuntu APT bridge (`linuxPackages.ts`) through `wryxPkgService`.
//! Every stage, result and log shown here comes from those services; nothing
//! is simulated and no password is ever stored or logged.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  appManager,
  buildUnifiedInstalledItems,
  cancelPkgTask,
  clearFinishedQueueTasks,
  clearPkgHistory,
  clearRegistryCache,
  cleanAptCache,
  consumePendingWryxosAppLaunch,
  detectLinuxEnvironment,
  enqueuePkgTask,
  fetchRegistry,
  getAptPackageInfo,
  getLinuxSettings,
  getLinuxStorageInfo,
  getPkgHistory,
  getPkgQueueTasks,
  getRegistryMetadata,
  getStatus,
  getWryxPkgSettings,
  installAptPackage,
  isSafeLinuxCliCommand,
  isValidAptQuery,
  isValidDebianPackageName,
  isValidLinuxDistroName,
  isValidPackageId,
  launchLinuxGuiApplication,
  linuxLogsFromResponse,
  listAptSources,
  listAptUpdates,
  listInstalledAptPackages,
  onStatusChange,
  openLinuxSession,
  packageManager,
  removeAptPackage,
  resolveLinuxApplication,
  runApplication,
  saveLinuxSettings,
  saveWryxPkgSettings,
  searchAptPackages,
  stripAnsi,
  subscribePkgQueue,
  subscribeWryxosAppLaunch,
  unmountReactApp,
  updateAptIndex,
  upgradeAptPackage,
  notifyPackage,
  notifyUpdate,
  notifySystem,
  notifyApp,
  notifySecurity,
  type CompanionStatus,
  type InstallResult,
  type LinuxEnvironmentReport,
  type LinuxInstalledRecord,
  type LinuxPackageBridgeResponse,
  type LinuxSession,
  type LinuxSettings,
  type LinuxStorageInfo,
  type PackageInfo,
  type PackageLifecycleStage,
  type PackageRegistryEntry,
  type PackageUpdateInfo,
  type PkgHistoryEntry,
  type PkgQueueRunResult,
  type PkgQueueTask,
  type WryxPkgSettings,
  type WryxPkgStorageSummary,
} from '../../system';
import type {
  AptUpdateItem,
  CliSessionState,
  ConfirmModalState,
  LinuxDetailTarget,
  LinuxPrivilegedActionSpec,
  LinuxSearchItem,
  PasswordModalState,
  PkgDetailTarget,
  RunningWryxosApp,
  WryxPkgController,
  WryxPkgTab,
} from '../wryxpkg/types';
import {
  actionLabel,
  ensureCompanionBridgeReady,
  errorMessage,
  fallbackMetadata,
  linuxDistroIsValid,
  metadataFromInstalled,
  sanitizeInstalledRecords,
  sanitizeLinuxPackageInfo,
  sanitizeLinuxSearchResults,
  sanitizeLinuxSources,
  sanitizeLinuxStorage,
  sanitizeLinuxUpdates,
  sanitizeResolvedLinuxApp,
} from '../wryxpkg/controllerHelpers';
import { DiscoverView, InstalledView, LinuxView, WryxosCatalogView } from '../wryxpkg/WryxPkgViews';
import { HistoryView, QueueView, UpdatesView } from '../wryxpkg/WryxPkgOperationsViews';
import { DetailsView } from '../wryxpkg/WryxPkgDetailView';
import { SettingsView, SourcesView } from '../wryxpkg/WryxPkgSourcesSettingsViews';
import {
  ErrorNotice,
  IndeterminateBar,
  isActiveStage,
  Notice,
  OriginBadge,
  PkgButton,
  StatusPill,
} from '../wryxpkg/PkgUi';

interface TabDefinition {
  id: WryxPkgTab;
  label: string;
  icon: string;
}

const TABS: readonly TabDefinition[] = [
  { id: 'discover', label: 'Discover', icon: 'explore' },
  { id: 'wryxos', label: 'WryxOS Applications', icon: 'deployed_code' },
  { id: 'linux', label: 'Linux Applications', icon: 'terminal' },
  { id: 'installed', label: 'Installed', icon: 'inventory_2' },
  { id: 'updates', label: 'Updates', icon: 'update' },
  { id: 'queue', label: 'Installation Queue', icon: 'queue' },
  { id: 'history', label: 'Download History', icon: 'history' },
  { id: 'sources', label: 'Package Sources', icon: 'source' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

const ALLOWED_LINUX_ACTIONS: readonly LinuxPrivilegedActionSpec['action'][] = [
  'install',
  'remove',
  'upgrade',
  'update_index',
  'clean_cache',
];

const MAX_CLI_LINES = 400;
const MAX_CLI_LINE_LENGTH = 2000;

function activeStageForwarder(
  setStage: (stage: PackageLifecycleStage, detail?: string) => void,
): (stage: PackageLifecycleStage, detail?: string) => void {
  return (stage, detail) => {
    // Terminal stages are written by the queue itself once the real operation
    // result (and history) is known; forward only genuine intermediate stages.
    if (isActiveStage(stage)) setStage(stage, detail);
  };
}

function mapInstallResult(result: InstallResult): PkgQueueRunResult {
  const warnings = result.warnings.length > 0 ? [result.warnings.join('\n')] : [];
  if (result.success) {
    return { ok: true, version: result.version, logs: warnings };
  }
  const cancelled = result.error === 'Installation cancelled';
  return {
    ok: false,
    cancelled,
    version: result.version,
    error: result.error ?? 'Installation failed',
    logs: warnings,
  };
}

function runLinuxPrivilegedSpec(
  spec: LinuxPrivilegedActionSpec,
  password?: string,
  signal?: AbortSignal,
): Promise<LinuxPackageBridgeResponse> {
  switch (spec.action) {
    case 'install':
      return installAptPackage(spec.distro, spec.packageName as string, password, signal);
    case 'remove':
      return removeAptPackage(spec.distro, spec.packageName as string, password, signal);
    case 'upgrade':
      return upgradeAptPackage(spec.distro, spec.packageName as string, password, signal);
    case 'update_index':
      return updateAptIndex(spec.distro, password, signal);
    case 'clean_cache':
      return cleanAptCache(spec.distro, password, signal);
    default:
      return Promise.resolve({
        ok: false,
        action: 'install',
        distro: spec.distro,
        error: 'Unsupported Linux package action',
      });
  }
}

function appendBoundedCliLines(
  previous: string[],
  incoming: string[],
): string[] {
  const cleaned = incoming
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line, index, list) => line.length > 0 || (index > 0 && index < list.length - 1))
    .map((line) => (line.length > MAX_CLI_LINE_LENGTH ? line.slice(0, MAX_CLI_LINE_LENGTH) : line));
  if (cleaned.length === 0) return previous;
  return [...previous, ...cleaned].slice(-MAX_CLI_LINES);
}

/**
 * One-time sudo password prompt. The password only lives in this component's
 * local input state until submit; the parent receives it as a function
 * argument and resolves it straight into the pending bridge operation.
 */
const PasswordDialog: React.FC<{
  modal: PasswordModalState;
  onSubmit: (password: string) => Promise<string | null>;
  onCancel: () => void;
}> = ({ modal, onSubmit, onCancel }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>(modal.error);
  const [busy, setBusy] = useState(false);
  const aliveRef = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    aliveRef.current = true;
    inputRef.current?.focus();
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const cancel = () => {
    if (busy) return;
    setPassword('');
    onCancel();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!password) {
      setError('Enter the administrator password');
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await onSubmit(password);
    setPassword('');
    if (!aliveRef.current) return;
    setBusy(false);
    if (result) setError(result);
  };

  const target = modal.spec.packageName
    ? `${modal.spec.name} (${modal.spec.packageName})`
    : modal.spec.name;

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-gutter-md"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          cancel();
        }
      }}
    >
      <form
        onSubmit={(event) => void handleSubmit(event)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wryxpkg-password-title"
        className="w-full max-w-md rounded-lg bg-dark-surface-container border border-dark-outline-variant/60 shadow-2xl p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex items-start gap-gutter-sm">
          <span className="material-symbols-outlined text-headline-sm text-warning shrink-0" aria-hidden="true">
            admin_panel_settings
          </span>
          <div className="min-w-0">
            <h2 id="wryxpkg-password-title" className="font-title text-title-sm text-dark-on-surface">
              Administrator authorization required
            </h2>
            <p className="font-body text-body-xs text-dark-on-surface-variant mt-1 break-words">
              Ubuntu needs administrator rights to {actionLabel(modal.spec.action).toLowerCase()} {target} in{' '}
              <span className="font-mono">{modal.spec.distro}</span>.
            </p>
          </div>
        </div>
        <label className="flex flex-col gap-1">
          <span className="font-label text-label-sm text-dark-on-surface-variant">Ubuntu administrator password</span>
          <input
            ref={inputRef}
            autoFocus
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError(undefined);
            }}
            disabled={busy}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'wryxpkg-password-error' : undefined}
            className="px-2 py-1.5 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-body text-body-sm text-dark-on-surface outline-none focus:border-dark-primary disabled:opacity-50"
          />
        </label>
        {error && (
          <div id="wryxpkg-password-error">
            <ErrorNotice message={error} />
          </div>
        )}
        <Notice tone="warning">
          This one-time password is sent once to <span className="font-mono">sudo</span> stdin inside Ubuntu for
          this operation only. It is never stored, logged, or kept after submission.
        </Notice>
        <div className="flex items-center justify-end gap-gutter-xs flex-wrap">
          <PkgButton small onClick={cancel} disabled={busy}>
            Cancel
          </PkgButton>
          <PkgButton small variant="primary" type="submit" disabled={busy || password.length === 0}>
            {busy ? 'Authorizing…' : 'Authorize once'}
          </PkgButton>
        </div>
      </form>
    </div>
  );
};

export const WryxPkgApp: React.FC = () => {
  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  const [activeTab, setActiveTabState] = useState<WryxPkgTab>('discover');
  const [detail, setDetail] = useState<PkgDetailTarget | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | undefined>(undefined);

  const [catalog, setCatalogState] = useState<PackageRegistryEntry[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | undefined>(undefined);
  const [wryxosQuery, setWryxosQuery] = useState('');
  const [wryxosCategory, setWryxosCategory] = useState('All');

  const [installedPackages, setInstalledPackages] = useState<PackageInfo[]>([]);
  const [wryxosUpdates, setWryxosUpdates] = useState<PackageUpdateInfo[]>([]);
  const [wryxosUpdatesLoading, setWryxosUpdatesLoading] = useState(false);
  const [wryxosUpdatesError, setWryxosUpdatesError] = useState<string | undefined>(undefined);

  const [linuxReport, setLinuxReport] = useState<LinuxEnvironmentReport | null>(null);
  const [linuxLoading, setLinuxLoading] = useState(false);
  const [linuxError, setLinuxError] = useState<string | undefined>(undefined);
  const [linuxInstalled, setLinuxInstalled] = useState<LinuxInstalledRecord[]>([]);
  const [linuxInstalledLoading, setLinuxInstalledLoading] = useState(false);
  const [linuxInstalledError, setLinuxInstalledError] = useState<string | undefined>(undefined);
  const [linuxSearchQuery, setLinuxSearchQuery] = useState('');
  const [linuxSearchResults, setLinuxSearchResults] = useState<LinuxSearchItem[]>([]);
  const [linuxSearching, setLinuxSearching] = useState(false);
  const [linuxSearchError, setLinuxSearchError] = useState<string | undefined>(undefined);
  const [linuxUpdates, setLinuxUpdates] = useState<AptUpdateItem[]>([]);
  const [linuxUpdatesLoading, setLinuxUpdatesLoading] = useState(false);
  const [linuxUpdatesError, setLinuxUpdatesError] = useState<string | undefined>(undefined);
  const [linuxUpdatesLoaded, setLinuxUpdatesLoaded] = useState(false);
  const [linuxSources, setLinuxSources] = useState<Array<{ file: string; line: string }>>([]);
  const [linuxSourcesLoading, setLinuxSourcesLoading] = useState(false);
  const [linuxSourcesLoaded, setLinuxSourcesLoaded] = useState(false);
  const [linuxSourcesError, setLinuxSourcesError] = useState<string | undefined>(undefined);
  const [linuxInstalledQuery, setLinuxInstalledQuery] = useState('');
  const [linuxInstalledLimit, setLinuxInstalledLimit] = useState(100);

  const [installedQuery, setInstalledQuery] = useState('');
  const [installedOriginFilter, setInstalledOriginFilter] = useState<'all' | 'wryxos' | 'linux'>('all');

  const [queueTasks, setQueueTasksState] = useState<PkgQueueTask[]>(() => getPkgQueueTasks());
  const [queueTick, setQueueTick] = useState(0);
  const [history, setHistory] = useState<PkgHistoryEntry[]>(() => getPkgHistory());

  const [settings, setSettings] = useState<WryxPkgSettings>(() => getWryxPkgSettings());
  const [linuxSettings, setLinuxSettings] = useState<LinuxSettings>(() => getLinuxSettings());
  const [wryxosStorage, setWryxosStorage] = useState<WryxPkgStorageSummary>(() =>
    packageManager.getStorageUsage(),
  );
  const [linuxStorage, setLinuxStorage] = useState<LinuxStorageInfo | null>(null);
  const [linuxStorageLoading, setLinuxStorageLoading] = useState(false);
  const [linuxStorageError, setLinuxStorageError] = useState<string | undefined>(undefined);

  const [companionStatus, setCompanionStatus] = useState<CompanionStatus>(() => getStatus());
  const [runningApp, setRunningAppState] = useState<RunningWryxosApp | null>(null);
  const [runningLaunchNonce, setRunningLaunchNonce] = useState(0);
  const [cliSession, setCliSession] = useState<CliSessionState | null>(null);
  const [cliInput, setCliInput] = useState('');
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [passwordModal, setPasswordModal] = useState<PasswordModalState | null>(null);
  const [permissionRevision, setPermissionRevision] = useState(0);

  // -------------------------------------------------------------------------
  // Refs
  // -------------------------------------------------------------------------
  const mountedRef = useRef(true);
  const catalogRef = useRef(catalog);
  const linuxReportRef = useRef(linuxReport);
  const linuxSettingsRef = useRef(linuxSettings);
  const settingsRef = useRef(settings);
  const runningAppRef = useRef<RunningWryxosApp | null>(null);
  const runningContainerRef = useRef<HTMLDivElement | null>(null);
  const cliSessionRef = useRef<LinuxSession | null>(null);
  const cliTokenRef = useRef(0);
  const cliOutputRef = useRef<HTMLDivElement | null>(null);
  const cliInputRef = useRef<HTMLInputElement | null>(null);
  const passwordResolverRef = useRef<{ resolve: (value: string | null) => void } | null>(null);
  const readyRef = useRef(false);
  const launchWryxosRef = useRef<(appId: string) => void>(() => {});

  const detailSeqRef = useRef(0);
  const linuxEnvSeqRef = useRef(0);
  const linuxInstalledSeqRef = useRef(0);
  const linuxSearchSeqRef = useRef(0);
  const linuxUpdatesSeqRef = useRef(0);
  const linuxSourcesSeqRef = useRef(0);
  const linuxStorageSeqRef = useRef(0);
  const wryxosUpdatesSeqRef = useRef(0);

  catalogRef.current = catalog;
  linuxReportRef.current = linuxReport;
  linuxSettingsRef.current = linuxSettings;
  settingsRef.current = settings;

  // Local notify wrapper that uses the shared notification system
  const notify = useCallback((message: string) => {
    const text = typeof message === 'string' ? message.trim() : '';
    if (text) notifySystem('WryxPKG', text, 'normal');
  }, []);

  const unifiedInstalled = useMemo(
    () => buildUnifiedInstalledItems(installedPackages, linuxInstalled),
    [installedPackages, linuxInstalled],
  );

  // -------------------------------------------------------------------------
  // Small helpers
  // -------------------------------------------------------------------------
  const setRunning = useCallback((next: RunningWryxosApp | null) => {
    runningAppRef.current = next;
    setRunningAppState(next);
  }, []);

  const setQueueTasks = useCallback((next: PkgQueueTask[]) => {
    setQueueTasksState(next);
  }, []);

  const metadataFor = useCallback((entry: PackageRegistryEntry) => {
    try {
      return getRegistryMetadata(entry);
    } catch {
      return fallbackMetadata(entry.name);
    }
  }, []);

  const refreshInstalled = useCallback(() => {
    try {
      setInstalledPackages(packageManager.getAllInstalled());
      setWryxosStorage(packageManager.getStorageUsage());
    } catch (error) {
      notifyPackage('Package list unavailable', `Unable to read installed WryxOS packages: ${errorMessage(error)}`, 'high');
    }
  }, []);

  const refreshHistory = useCallback(() => {
    setHistory(getPkgHistory());
  }, []);

  const refreshCatalog = useCallback(
    (force = false) => {
      setCatalogLoading(true);
      setCatalogError(undefined);
      void (async () => {
        try {
          const entries = await fetchRegistry(force === true);
          if (!mountedRef.current) return;
          catalogRef.current = entries;
          setCatalogState(entries);
        } catch (error) {
          if (mountedRef.current) setCatalogError(errorMessage(error));
        } finally {
          if (mountedRef.current) setCatalogLoading(false);
        }
      })();
    },
    [],
  );

  const refreshWryxosUpdates = useCallback(() => {
    const seq = ++wryxosUpdatesSeqRef.current;
    setWryxosUpdatesLoading(true);
    setWryxosUpdatesError(undefined);
    void (async () => {
      try {
        const updates = await packageManager.getAvailableUpdates();
        if (!mountedRef.current || seq !== wryxosUpdatesSeqRef.current) return;
        setWryxosUpdates(updates);
      } catch (error) {
        if (mountedRef.current && seq === wryxosUpdatesSeqRef.current) {
          setWryxosUpdatesError(errorMessage(error));
        }
      } finally {
        if (mountedRef.current && seq === wryxosUpdatesSeqRef.current) {
          setWryxosUpdatesLoading(false);
        }
      }
    })();
  }, []);

  const updateSettings = useCallback((patch: Partial<WryxPkgSettings>) => {
    const next = saveWryxPkgSettings(patch);
    settingsRef.current = next;
    setSettings(next);
  }, []);

  const updateLinuxSettings = useCallback((patch: Partial<LinuxSettings>) => {
    const next = saveLinuxSettings(patch);
    linuxSettingsRef.current = next;
    setLinuxSettings(next);
  }, []);

  const clearRegistryCacheAndRefresh = useCallback(() => {
    clearRegistryCache();
    refreshCatalog(true);
    notifySystem('Catalog refreshed', 'WryxOS catalog cache cleared; refreshing from the configured source', 'normal');
  }, [refreshCatalog]);

  const clearHistory = useCallback(() => {
    clearPkgHistory();
    setHistory(getPkgHistory());
    notifySystem('History cleared', 'Installation history cleared', 'low');
  }, []);

  const cancelTask = useCallback(
    (id: string) => {
      const cancelled = cancelPkgTask(id);
      setQueueTasks(getPkgQueueTasks());
      if (!cancelled) notifySystem('Task cancellation', 'This task can no longer be cancelled', 'normal');
    },
    [setQueueTasks],
  );

  const clearFinishedTasks = useCallback(() => {
    clearFinishedQueueTasks();
    setQueueTasks(getPkgQueueTasks());
  }, [setQueueTasks]);

  const showMoreLinuxInstalled = useCallback(() => {
    setLinuxInstalledLimit((limit) => Math.min(4000, limit + 100));
  }, []);

  // -------------------------------------------------------------------------
  // Running WryxOS application window (real WryxOS React runtime mount)
  // -------------------------------------------------------------------------
  const closeRunningApp = useCallback(() => {
    const container = runningContainerRef.current;
    if (container) unmountReactApp(container);
    setRunning(null);
  }, [setRunning]);

  const launchWryxos = useCallback(
    (appId: string) => {
      if (!isValidPackageId(appId)) {
        notifySystem('Launch error', 'Invalid WryxOS application id', 'high');
        return;
      }
      const installed = packageManager.getInstalled(appId);
      if (!installed) {
        notifySystem('Launch error', `${appId} is not installed in WryxFS`, 'high');
        return;
      }
      if (installed.enabled === false) {
        notifySystem('Launch error', `${installed.manifest.name} is disabled. Enable it before launching.`, 'high');
        return;
      }
      const current = runningAppRef.current;
      if (current) {
        if (current.appId === appId && current.status !== 'error') {
          notifySystem('Already running', `${installed.manifest.name} is already open in the WryxOS runtime`, 'normal');
          return;
        }
        closeRunningApp();
      }
      setRunning({
        appId,
        name: installed.manifest.name || appId,
        status: 'starting',
      });
      setRunningLaunchNonce((nonce) => nonce + 1);
    },
    [closeRunningApp, setRunning],
  );

  // -------------------------------------------------------------------------
  // WryxOS catalog / installed details
  // -------------------------------------------------------------------------
  const openWryxosDetail = useCallback(
    (appId: string, entry?: PackageRegistryEntry) => {
      if (!isValidPackageId(appId)) {
        notifySystem('Detail error', 'Invalid WryxOS application id', 'high');
        return;
      }
      detailSeqRef.current += 1;
      const installed = packageManager.getInstalled(appId);
      const candidate = entry && entry.name === appId
        ? entry
        : catalogRef.current.find((item) => item.name === appId);
      const metadata = candidate
        ? metadataFor(candidate)
        : installed
          ? metadataFromInstalled(installed)
          : fallbackMetadata(appId);
      setDetail({ origin: 'wryxos', appId, entry: candidate, metadata });
      setDetailError(undefined);
      setDetailLoading(false);
    },
    [metadataFor],
  );

  const loadLinuxDetail = useCallback((name: string, distro: string, seq: number) => {
    setDetailLoading(true);
    setDetailError(undefined);
    void (async () => {
      try {
        const response = await getAptPackageInfo(distro, name);
        if (!mountedRef.current || detailSeqRef.current !== seq) return;
        if (!response.ok) {
          setDetailError(response.error ?? 'apt-cache show could not read package metadata');
          return;
        }
        const info = sanitizeLinuxPackageInfo(response.info);
        if (!info || info.name !== name) {
          setDetailError('apt-cache did not return valid metadata for this package');
          return;
        }
        setDetail((previous) =>
          previous && previous.origin === 'linux' && previous.name === name && previous.distro === distro
            ? { ...previous, info }
            : previous,
        );
      } catch (error) {
        if (mountedRef.current && detailSeqRef.current === seq) setDetailError(errorMessage(error));
      } finally {
        if (mountedRef.current && detailSeqRef.current === seq) setDetailLoading(false);
      }
    })();
  }, []);

  const openLinuxDetail = useCallback(
    (
      name: string,
      options?: {
        distro?: string;
        info?: import('../../system').LinuxPackageInfo;
        description?: string;
        installedRecord?: import('../wryxpkg/types').LinuxInstalledSummary;
      },
    ) => {
      const distro = options?.distro ?? linuxReportRef.current?.distro ?? null;
      if (!isValidDebianPackageName(name) || !linuxDistroIsValid(distro)) {
        notifySystem('Detail error', 'Invalid Ubuntu package details request', 'high');
        return;
      }
      const seq = ++detailSeqRef.current;
      const base: LinuxDetailTarget = {
        origin: 'linux',
        distro,
        name,
        entryDescription:
          typeof options?.description === 'string' ? options.description.slice(0, 500) : undefined,
        installedRecord: options?.installedRecord,
      };
      if (options?.info) {
        const info = sanitizeLinuxPackageInfo(options.info);
        if (info && info.name === name) {
          base.info = info;
        }
      }
      setDetail(base);
      setDetailError(undefined);
      loadLinuxDetail(name, distro, seq);
    },
    [loadLinuxDetail],
  );

  const closeDetail = useCallback(() => {
    detailSeqRef.current += 1;
    setDetail(null);
    setDetailError(undefined);
    setDetailLoading(false);
  }, []);

  // -------------------------------------------------------------------------
  // Ubuntu environment and data refreshers
  // -------------------------------------------------------------------------
  const resetLinuxData = useCallback(() => {
    linuxInstalledSeqRef.current += 1;
    linuxSearchSeqRef.current += 1;
    linuxUpdatesSeqRef.current += 1;
    linuxSourcesSeqRef.current += 1;
    linuxStorageSeqRef.current += 1;
    setLinuxInstalled([]);
    setLinuxInstalledLoading(false);
    setLinuxInstalledError(undefined);
    setLinuxSearchResults([]);
    setLinuxSearching(false);
    setLinuxSearchError(undefined);
    setLinuxUpdates([]);
    setLinuxUpdatesLoading(false);
    setLinuxUpdatesError(undefined);
    setLinuxUpdatesLoaded(false);
    setLinuxSources([]);
    setLinuxSourcesLoading(false);
    setLinuxSourcesLoaded(false);
    setLinuxSourcesError(undefined);
    setLinuxStorage(null);
    setLinuxStorageLoading(false);
    setLinuxStorageError(undefined);
    setLinuxInstalledLimit(100);
  }, []);

  const refreshLinuxInstalled = useCallback((distroOverride?: string) => {
    const distro = distroOverride ?? linuxReportRef.current?.distro ?? null;
    if (!isValidLinuxDistroName(distro)) {
      setLinuxInstalledError('Check Ubuntu integration before scanning installed packages');
      return;
    }
    const seq = ++linuxInstalledSeqRef.current;
    setLinuxInstalledLoading(true);
    setLinuxInstalledError(undefined);
    void (async () => {
      try {
        const response = await listInstalledAptPackages(distro);
        if (!mountedRef.current || seq !== linuxInstalledSeqRef.current) return;
        if (!response.ok) {
          setLinuxInstalledError(response.error ?? 'dpkg-query failed inside Ubuntu');
          return;
        }
        const records = sanitizeInstalledRecords(response.installedPackages, distro);
        if (!mountedRef.current || seq !== linuxInstalledSeqRef.current) return;
        setLinuxInstalled(records);
      } catch (error) {
        if (mountedRef.current && seq === linuxInstalledSeqRef.current) {
          setLinuxInstalledError(errorMessage(error));
        }
      } finally {
        if (mountedRef.current && seq === linuxInstalledSeqRef.current) {
          setLinuxInstalledLoading(false);
        }
      }
    })();
  }, []);

  const searchLinux = useCallback(() => {
    const query = linuxSearchQuery.trim();
    const distro = linuxReportRef.current?.distro ?? null;
    if (!isValidLinuxDistroName(distro)) {
      setLinuxSearchError('Check Ubuntu integration before searching APT packages');
      return;
    }
    if (!isValidAptQuery(query)) {
      setLinuxSearchError('Invalid package search query');
      return;
    }
    const seq = ++linuxSearchSeqRef.current;
    setLinuxSearching(true);
    setLinuxSearchError(undefined);
    void (async () => {
      try {
        const response = await searchAptPackages(distro, query);
        if (!mountedRef.current || seq !== linuxSearchSeqRef.current) return;
        if (!response.ok) {
          setLinuxSearchResults([]);
          setLinuxSearchError(response.error ?? 'apt-cache search failed inside Ubuntu');
          return;
        }
        setLinuxSearchResults(sanitizeLinuxSearchResults(response.packages));
      } catch (error) {
        if (mountedRef.current && seq === linuxSearchSeqRef.current) {
          setLinuxSearchError(errorMessage(error));
        }
      } finally {
        if (mountedRef.current && seq === linuxSearchSeqRef.current) setLinuxSearching(false);
      }
    })();
  }, [linuxSearchQuery]);

  const refreshLinuxUpdates = useCallback((distroOverride?: string) => {
    const report = linuxReportRef.current;
    const distro = distroOverride ?? report?.distro ?? null;
    if (!isValidLinuxDistroName(distro) || !report?.environment?.aptAvailable) {
      setLinuxUpdatesError('Ubuntu APT is not available for this distribution');
      return;
    }
    const seq = ++linuxUpdatesSeqRef.current;
    setLinuxUpdatesLoading(true);
    setLinuxUpdatesError(undefined);
    void (async () => {
      try {
        const response = await listAptUpdates(distro);
        if (!mountedRef.current || seq !== linuxUpdatesSeqRef.current) return;
        if (!response.ok) {
          setLinuxUpdatesError(response.error ?? 'apt-get update failed inside Ubuntu');
          return;
        }
        setLinuxUpdates(sanitizeLinuxUpdates(response.updates));
        setLinuxUpdatesLoaded(true);
      } catch (error) {
        if (mountedRef.current && seq === linuxUpdatesSeqRef.current) {
          setLinuxUpdatesError(errorMessage(error));
        }
      } finally {
        if (mountedRef.current && seq === linuxUpdatesSeqRef.current) setLinuxUpdatesLoading(false);
      }
    })();
  }, []);

  const refreshLinuxSources = useCallback(() => {
    const distro = linuxReportRef.current?.distro ?? null;
    if (!isValidLinuxDistroName(distro)) {
      setLinuxSourcesError('Check Ubuntu integration before reading APT sources');
      return;
    }
    const seq = ++linuxSourcesSeqRef.current;
    setLinuxSourcesLoading(true);
    setLinuxSourcesError(undefined);
    void (async () => {
      try {
        const response = await listAptSources(distro);
        if (!mountedRef.current || seq !== linuxSourcesSeqRef.current) return;
        if (!response.ok) {
          setLinuxSourcesError(response.error ?? 'Unable to read configured APT sources');
          return;
        }
        setLinuxSources(sanitizeLinuxSources(response.aptSources));
        setLinuxSourcesLoaded(true);
      } catch (error) {
        if (mountedRef.current && seq === linuxSourcesSeqRef.current) {
          setLinuxSourcesError(errorMessage(error));
        }
      } finally {
        if (mountedRef.current && seq === linuxSourcesSeqRef.current) setLinuxSourcesLoading(false);
      }
    })();
  }, []);

  const refreshLinuxStorage = useCallback((distroOverride?: string) => {
    const distro = distroOverride ?? linuxReportRef.current?.distro ?? null;
    if (!isValidLinuxDistroName(distro)) {
      setLinuxStorageError('Check Ubuntu integration before reading Linux storage');
      return;
    }
    const seq = ++linuxStorageSeqRef.current;
    setLinuxStorageLoading(true);
    setLinuxStorageError(undefined);
    void (async () => {
      try {
        const response = await getLinuxStorageInfo(distro);
        if (!mountedRef.current || seq !== linuxStorageSeqRef.current) return;
        if (!response.ok) {
          setLinuxStorageError(response.error ?? 'Unable to read Ubuntu disk usage');
          return;
        }
        const storage = sanitizeLinuxStorage(response.storage);
        if (!storage) {
          setLinuxStorageError('Ubuntu did not return valid disk usage data');
          return;
        }
        setLinuxStorage(storage);
      } catch (error) {
        if (mountedRef.current && seq === linuxStorageSeqRef.current) {
          setLinuxStorageError(errorMessage(error));
        }
      } finally {
        if (mountedRef.current && seq === linuxStorageSeqRef.current) setLinuxStorageLoading(false);
      }
    })();
  }, []);

  const refreshLinuxEnvironment = useCallback(
    (preferred?: string) => {
      if (preferred !== undefined && preferred !== null && !isValidLinuxDistroName(preferred)) {
        notifySystem('Invalid distro', 'Invalid WSL distribution name', 'high');
        return;
      }
      const seq = ++linuxEnvSeqRef.current;
      setLinuxLoading(true);
      setLinuxError(undefined);
      void (async () => {
        try {
          const ready = await ensureCompanionBridgeReady();
          if (!mountedRef.current || seq !== linuxEnvSeqRef.current) return;
          if (!ready.ok) {
            if (seq === linuxEnvSeqRef.current) {
              linuxReportRef.current = null;
              setLinuxReport(null);
              resetLinuxData();
            }
            setLinuxError(ready.error ?? 'WryxBridge companion is not available');
            return;
          }
          const report = await detectLinuxEnvironment(
            preferred ?? linuxSettingsRef.current.defaultDistro ?? null,
          );
          if (!mountedRef.current || seq !== linuxEnvSeqRef.current) return;
          setLinuxReport(report);
          linuxReportRef.current = report;
          setLinuxError(report.error);
          resetLinuxData();
          if (report.distro && report.environment?.aptAvailable) {
            // The user explicitly asked to inspect Ubuntu; load its real package and storage data.
            refreshLinuxInstalled(report.distro);
            refreshLinuxStorage(report.distro);
          }
        } catch (error) {
          if (mountedRef.current && seq === linuxEnvSeqRef.current) {
            linuxReportRef.current = null;
            setLinuxReport(null);
            resetLinuxData();
            setLinuxError(errorMessage(error));
          }
        } finally {
          if (mountedRef.current && seq === linuxEnvSeqRef.current) setLinuxLoading(false);
        }
      })();
    },
    [notify, refreshLinuxInstalled, refreshLinuxStorage, resetLinuxData],
  );

  // -------------------------------------------------------------------------
  // Detail refresh
  // -------------------------------------------------------------------------
  const refreshDetail = useCallback(() => {
    const current = detail;
    if (!current) return;
    if (current.origin === 'wryxos') {
      const appId = current.appId;
      setDetailLoading(true);
      setDetailError(undefined);
      void (async () => {
        try {
          refreshInstalled();
          const entries = await fetchRegistry(false);
          if (!mountedRef.current) return;
          catalogRef.current = entries;
          setCatalogState(entries);
          const installed = packageManager.getInstalled(appId);
          const entry = entries.find((item) => item.name === appId);
          const metadata = entry
            ? metadataFor(entry)
            : installed
              ? metadataFromInstalled(installed)
              : current.metadata;
          setDetail((previous) =>
            previous && previous.origin === 'wryxos' && previous.appId === appId
              ? { ...previous, entry, metadata }
              : previous,
          );
        } catch (error) {
          if (mountedRef.current) setDetailError(errorMessage(error));
        } finally {
          if (mountedRef.current) setDetailLoading(false);
        }
      })();
      return;
    }
    const seq = ++detailSeqRef.current;
    loadLinuxDetail(current.name, current.distro, seq);
    if (linuxReportRef.current?.distro === current.distro) {
      refreshLinuxInstalled(current.distro);
    }
  }, [detail, loadLinuxDetail, metadataFor, refreshInstalled, refreshLinuxInstalled]);

  // -------------------------------------------------------------------------
  // WryxOS package actions
  // -------------------------------------------------------------------------
  const enqueueWryxosTask = useCallback(
    (
      appId: string,
      name: string,
      action: 'install' | 'update' | 'remove',
      version: string | undefined,
      source: string,
      run: (context: {
        setStage: (stage: PackageLifecycleStage, detail?: string) => void;
        signal: AbortSignal;
      }) => Promise<PkgQueueRunResult>,
    ) => {
      enqueuePkgTask({
        origin: 'wryxos',
        packageId: appId,
        name,
        action,
        version,
        source,
        run,
        onSettled: (task) => {
          refreshInstalled();
          refreshWryxosUpdates();
          refreshHistory();
          if (task.stage === 'Completed') {
            if (action === 'remove') notifyPackage('Removed', `Removed ${name} from WryxFS`, 'normal', name);
            else if (action === 'update') notifyUpdate('Updated', `Updated ${name} to ${task.version ?? version ?? 'latest'}`);
            else notifyPackage('Installed', `Installed ${name}${task.version ? ` v${task.version}` : ''}`, 'normal', name);
          } else if (task.stage === 'Cancelled') {
            notifySystem('Cancelled', `${actionLabel(action)} cancelled for ${name}`, 'normal');
          } else {
            notifySystem('Failed', `${actionLabel(action)} failed for ${name}: ${task.error ?? 'unknown error'}`, 'high');
          }
        },
      });
    },
    [refreshHistory, refreshInstalled, refreshWryxosUpdates],
  );

  const installWryxos = useCallback(
    (entry: PackageRegistryEntry) => {
      if (!entry || !isValidPackageId(entry.name) || typeof entry.version !== 'string') {
        notifySystem('Install error', 'Invalid WryxOS package entry', 'high');
        return;
      }
      if (packageManager.isInstalled(entry.name)) {
        notifySystem('Already installed', `${metadataFor(entry).name} is already installed. Use Update when a newer version is available.`, 'normal');
        return;
      }
      const metadata = metadataFor(entry);
      const source = entry.source === 'remote' ? 'Remote WryxOS registry' : 'Bundled WryxOS catalog';
      enqueueWryxosTask(entry.name, metadata.name, 'install', entry.version, source, async ({ setStage, signal }) => {
        try {
          const result = await packageManager.install(entry.name, entry.version, {
            signal,
            onStage: activeStageForwarder(setStage),
          });
          return mapInstallResult(result);
        } catch (error) {
          return { ok: false, error: errorMessage(error) };
        }
      });
    },
    [enqueueWryxosTask, metadataFor],
  );

  const updateWryxos = useCallback(
    (appId: string) => {
      if (!isValidPackageId(appId)) {
        notifySystem('Update error', 'Invalid WryxOS application id', 'high');
        return;
      }
      const installed = packageManager.getInstalled(appId);
      if (!installed) {
        notifySystem('Update error', `${appId} is not installed`, 'high');
        return;
      }
      const name = installed.manifest.name || appId;
      enqueueWryxosTask(appId, name, 'update', undefined, 'WryxOS catalog', async ({ setStage, signal }) => {
        try {
          const result = await packageManager.update(appId, {
            signal,
            onStage: activeStageForwarder(setStage),
          });
          return mapInstallResult(result);
        } catch (error) {
          return { ok: false, error: errorMessage(error) };
        }
      });
    },
    [enqueueWryxosTask],
  );

  const uninstallWryxos = useCallback(
    (appId: string) => {
      if (!isValidPackageId(appId)) {
        notifySystem('Uninstall error', 'Invalid WryxOS application id', 'high');
        return;
      }
      const installed = packageManager.getInstalled(appId);
      if (!installed) {
        notifySystem('Uninstall error', `${appId} is not installed`, 'high');
        return;
      }
      const name = installed.manifest.name || appId;
      const version = installed.manifest.version;
      const source =
        installed.manifest.repository === 'bundled://wryxos-pkg'
          ? 'Bundled WryxOS catalog'
          : installed.manifest.repository ?? 'WryxOS package';
      setConfirmModal({
        title: 'Uninstall WryxOS application',
        body: `Remove ${name} (${appId}) v${version} from WryxFS and unregister it from the WryxOS application manager? Installed files and permission overrides are deleted. Installation history remains recorded.`,
        confirmLabel: 'Uninstall',
        danger: true,
        onConfirm: () => {
          enqueueWryxosTask(appId, name, 'remove', version, source, async ({ setStage }) => {
            setStage('Preparing', `Stopping and unregistering ${name}`);
            try {
              if (runningAppRef.current?.appId === appId) closeRunningApp();
              await packageManager.uninstall(appId);
              return { ok: true, version };
            } catch (error) {
              return { ok: false, error: errorMessage(error) };
            }
          });
        },
      });
    },
    [closeRunningApp, enqueueWryxosTask],
  );

  const enableWryxos = useCallback(
    (appId: string) => {
      if (!isValidPackageId(appId)) {
        notifySystem('Enable error', 'Invalid WryxOS application id', 'high');
        return;
      }
      const installed = packageManager.getInstalled(appId);
      if (!installed) {
        notifySystem('Enable error', `${appId} is not installed`, 'high');
        return;
      }
      const name = installed.manifest.name || appId;
      if (installed.enabled) {
        notifySystem('Already enabled', `${name} is already enabled`, 'normal');
        return;
      }
      void (async () => {
        try {
          await packageManager.enable(appId);
          if (!mountedRef.current) return;
          refreshInstalled();
          notifyPackage('Enabled', `Enabled ${name}`, 'normal', name);
        } catch (error) {
          if (mountedRef.current) notifySystem('Enable failed', `Unable to enable ${name}: ${errorMessage(error)}`, 'high');
        }
      })();
    },
    [refreshInstalled],
  );

  const disableWryxos = useCallback(
    (appId: string) => {
      if (!isValidPackageId(appId)) {
        notify('Invalid WryxOS application id');
        return;
      }
      const installed = packageManager.getInstalled(appId);
      if (!installed) {
        notifySystem('Disable error', `${appId} is not installed`, 'high');
        return;
      }
      const name = installed.manifest.name || appId;
      if (!installed.enabled) {
        notifySystem('Already disabled', `${name} is already disabled`, 'normal');
        return;
      }
      if (runningAppRef.current?.appId === appId) closeRunningApp();
      void (async () => {
        try {
          await packageManager.disable(appId);
          if (!mountedRef.current) return;
          refreshInstalled();
          notifyPackage('Disabled', `Disabled ${name}`, 'normal', name);
        } catch (error) {
          if (mountedRef.current) notifySystem('Disable failed', `Unable to disable ${name}: ${errorMessage(error)}`, 'high');
        }
      })();
    },
    [closeRunningApp, refreshInstalled],
  );

  const verifyWryxos = useCallback(
    async (appId: string): Promise<{ verified: boolean; error?: string }> => {
      if (!isValidPackageId(appId)) {
        return { verified: false, error: 'Invalid WryxOS application id' };
      }
      try {
        const result = await packageManager.verifyPackage(appId);
        if (mountedRef.current) refreshInstalled();
        return result;
      } catch (error) {
        return { verified: false, error: errorMessage(error) };
      }
    },
    [refreshInstalled],
  );

  const isPermissionGranted = useCallback((appId: string, permission: string): boolean => {
    if (!isValidPackageId(appId) || typeof permission !== 'string') return false;
    const installed = packageManager.getInstalled(appId);
    if (!installed || !installed.manifest.permissions.includes(permission)) return false;
    try {
      return appManager.getGrantedPermissions(appId).includes(permission);
    } catch {
      return false;
    }
  }, []);

  const togglePermission = useCallback(
    (appId: string, permission: string, granted: boolean) => {
      if (!isValidPackageId(appId) || typeof permission !== 'string' || !permission) {
        notifySystem('Permission error', 'Invalid runtime permission change', 'high');
        return;
      }
      try {
        appManager.setPermissionGrant(appId, permission, granted === true);
        setPermissionRevision((revision) => revision + 1);
        notifySecurity('Permission changed', `${granted ? 'Granted' : 'Revoked'} ${permission} for ${appId}. It applies the next time the application launches.`, 'normal');
      } catch (error) {
        notifySystem('Permission error', `Unable to update ${permission}: ${errorMessage(error)}`, 'high');
      }
    },
    [],
  );

  const resetAppPermissions = useCallback(
    (appId: string) => {
      if (!isValidPackageId(appId)) {
        notifySystem('Permission error', 'Invalid WryxOS application id', 'high');
        return;
      }
      try {
        appManager.resetPermissions(appId);
        setPermissionRevision((revision) => revision + 1);
        notifySecurity('Permissions reset', `All declared permissions granted for ${appId}`, 'normal');
      } catch (error) {
        notifySystem('Permission error', `Unable to reset permissions: ${errorMessage(error)}`, 'high');
      }
    },
    [],
  );

  // -------------------------------------------------------------------------
  // Ubuntu APT actions (confirmation + one-time sudo password)
  // -------------------------------------------------------------------------
  const requestAdminPassword = useCallback(
    (spec: LinuxPrivilegedActionSpec, signal: AbortSignal): Promise<string | null> =>
      new Promise((resolve) => {
        if (signal.aborted) {
          resolve(null);
          return;
        }
        // Replace any previous pending prompt; only one authorization can be live.
        const previous = passwordResolverRef.current;
        if (previous) previous.resolve(null);

        let settled = false;
        let entry: { resolve: (value: string | null) => void } | null = null;
        const finish = (value: string | null) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          if (entry && passwordResolverRef.current === entry) passwordResolverRef.current = null;
          resolve(value);
        };
        const onAbort = () => {
          finish(null);
          if (mountedRef.current) {
            setPasswordModal((current) => (current && current.spec === spec ? null : current));
          }
        };
        entry = { resolve: finish };
        passwordResolverRef.current = entry;
        signal.addEventListener('abort', onAbort, { once: true });
        setPasswordModal({ spec });
      }),
    [],
  );

  const submitPassword = useCallback(async (password: string): Promise<string | null> => {
    const resolver = passwordResolverRef.current;
    if (!resolver) return 'No administrator authorization request is pending';
    if (typeof password !== 'string' || password.length === 0) {
      return 'Enter the administrator password';
    }
    passwordResolverRef.current = null;
    setPasswordModal(null);
    resolver.resolve(password);
    return null;
  }, []);

  const cancelPassword = useCallback(() => {
    const resolver = passwordResolverRef.current;
    passwordResolverRef.current = null;
    setPasswordModal(null);
    resolver?.resolve(null);
  }, []);

  const enqueueLinuxTask = useCallback(
    (spec: LinuxPrivilegedActionSpec) => {
      const packageId = spec.packageName ?? (spec.action === 'clean_cache' ? 'apt-cache' : 'apt-index');
      enqueuePkgTask({
        origin: 'linux',
        packageId,
        name: spec.name,
        action: spec.action,
        version: spec.version,
        distro: spec.distro,
        source: 'Ubuntu APT',
        run: async ({ setStage, signal }) => {
          const label = actionLabel(spec.action).toLowerCase();
          setStage('Preparing', `Running ${label} in ${spec.distro} through WryxBridge`);
          let response: LinuxPackageBridgeResponse;
          try {
            if (signal.aborted) {
              return { ok: false, cancelled: true, error: 'Cancelled before APT was started' };
            }
            response = await runLinuxPrivilegedSpec(spec, undefined, signal);
            if (!response.ok && response.authRequired) {
              const challengeLogs = linuxLogsFromResponse(response);
              if (signal.aborted) {
                return { ok: false, cancelled: true, error: 'Cancelled before APT was started', logs: challengeLogs };
              }
              if (!mountedRef.current) {
                return {
                  ok: false,
                  cancelled: true,
                  error: 'WryxPKG closed before administrator authorization was provided',
                  logs: challengeLogs,
                };
              }
              setStage(
                'Preparing',
                `Ubuntu requires administrator authorization to ${label} in ${spec.distro}`,
              );
              let oneTimePassword = await requestAdminPassword(spec, signal);
              if (oneTimePassword === null) {
                return {
                  ok: false,
                  cancelled: true,
                  error: signal.aborted
                    ? 'Cancelled before APT was started'
                    : 'Administrator authorization was not provided',
                  logs: challengeLogs,
                };
              }
              if (signal.aborted) {
                return { ok: false, cancelled: true, error: 'Cancelled before APT was started', logs: challengeLogs };
              }
              setStage(
                'Preparing',
                `Running ${label} in ${spec.distro} with one-time administrator authorization`,
              );
              // The password lives only in this local call argument and is
              // never placed in state, logs, history or error messages.
              try {
                response = await runLinuxPrivilegedSpec(spec, oneTimePassword, signal);
              } finally {
                // Drop our reference to the transient credential as soon as possible.
                oneTimePassword = '';
              }
            }
          } catch (error) {
            return { ok: false, error: errorMessage(error) };
          }

          const logs = linuxLogsFromResponse(response);
          if (response.action !== spec.action) {
            return {
              ok: false,
              error: `Ubuntu bridge reported action "${response.action}" for requested "${spec.action}"`,
              logs,
            };
          }
          if (response.ok) {
            return { ok: true, version: response.installedVersion, logs };
          }
          if (response.authRequired) {
            return {
              ok: false,
              error: response.error ?? 'sudo did not accept the one-time administrator authorization',
              logs,
            };
          }
          return {
            ok: false,
            cancelled: response.cancelled === true,
            error: response.error ?? `APT operation failed${response.code ? ` (${response.code})` : ''}`,
            logs,
          };
        },
        onSettled: (task) => {
          if (!mountedRef.current) return;
          refreshLinuxInstalled(spec.distro);
          refreshLinuxUpdates(spec.distro);
          refreshLinuxStorage(spec.distro);
          refreshHistory();
          if (task.stage === 'Completed') {
            if (spec.action === 'update_index') {
              notifySystem('APT index updated', 'APT package index updated', 'normal');
            } else if (spec.action === 'clean_cache') {
              notifySystem('APT cache cleaned', 'APT download cache cleaned', 'normal');
            } else if (spec.action === 'remove') {
              notifyPackage('Removed', `Removed ${spec.name} with APT`, 'normal', spec.name);
            } else if (spec.action === 'upgrade') {
              notifyPackage('Upgraded', `Upgraded ${spec.name} with APT`, 'normal', spec.name);
            } else {
              notifyPackage('Installed', `Installed ${spec.name} with APT${task.version ? ` v${task.version}` : ''}`, 'normal', spec.name);
            }
          } else if (task.stage === 'Cancelled') {
            notifySystem('Cancelled', `${actionLabel(spec.action)} cancelled for ${spec.name}`, 'normal');
          } else {
            notifySystem('Failed', `${actionLabel(spec.action)} failed for ${spec.name}: ${task.error ?? 'unknown error'}`, 'high');
          }
        },
      });
    },
    [refreshHistory, refreshLinuxInstalled, refreshLinuxStorage, refreshLinuxUpdates, requestAdminPassword],
  );

  const beginLinuxAction = useCallback(
    (input: LinuxPrivilegedActionSpec) => {
      if (!input || typeof input !== 'object') {
        notifySystem('Linux action error', 'Invalid Ubuntu package action', 'high');
        return;
      }
      if (!ALLOWED_LINUX_ACTIONS.includes(input.action)) {
        notifySystem('Linux action error', 'Unsupported Ubuntu package action', 'high');
        return;
      }
      if (!isValidLinuxDistroName(input.distro)) {
        notifySystem('Linux action error', 'Invalid WSL distribution name', 'high');
        return;
      }
      const report = linuxReportRef.current;
      if (!report?.environment?.aptAvailable || report.distro !== input.distro) {
        notifySystem('Linux action error', 'Check Ubuntu integration and APT availability before changing Ubuntu packages', 'high');
        return;
      }
      const needsPackage = input.action === 'install' || input.action === 'remove' || input.action === 'upgrade';
      const packageName = needsPackage ? input.packageName : undefined;
      if (needsPackage && !isValidDebianPackageName(packageName)) {
        notifySystem('Linux action error', 'Invalid Ubuntu package name', 'high');
        return;
      }
      if (typeof input.name !== 'string' || !input.name.trim()) {
        notifySystem('Linux action error', 'Invalid package display name', 'high');
        return;
      }

      const spec: LinuxPrivilegedActionSpec = {
        action: input.action,
        distro: input.distro,
        ...(packageName ? { packageName } : {}),
        name: input.name.trim().slice(0, 200),
        ...(typeof input.version === 'string' && input.version.trim()
          ? { version: input.version.trim().slice(0, 80) }
          : {}),
      };

      if (settingsRef.current.confirmLinuxChanges) {
        const label = actionLabel(spec.action);
        const target = packageName ? `${spec.name} (${packageName})` : spec.name;
        const detail =
          spec.action === 'install'
            ? `Run apt-get install for ${target} in ${spec.distro}? Ubuntu resolves and installs required dependencies as well.`
            : spec.action === 'remove'
              ? `Remove ${target} from ${spec.distro} with apt-get remove? Dependent packages are not removed automatically.`
              : spec.action === 'upgrade'
                ? `Upgrade ${target} in ${spec.distro} with apt-get --only-upgrade? Only this package is upgraded, never the whole distribution.`
                : spec.action === 'update_index'
                  ? `Run apt-get update in ${spec.distro}? This refreshes package indexes and does not upgrade installed packages.`
                  : `Run apt-get clean in ${spec.distro}? This only clears downloaded package archives from APT's cache.`;
        setConfirmModal({
          title: `${label} — Ubuntu APT`,
          body: `${detail}\n\nThis runs inside ${spec.distro} through WryxBridge. If Ubuntu requires administrator rights, WryxPKG asks for a one-time password and sends it only to sudo stdin. The result is recorded in installation history after APT and dpkg report it.`,
          confirmLabel: label,
          danger: spec.action === 'remove' || spec.action === 'clean_cache',
          onConfirm: () => {
            enqueueLinuxTask(spec);
          },
        });
        return;
      }
      enqueueLinuxTask(spec);
    },
    [enqueueLinuxTask, notify],
  );

  // -------------------------------------------------------------------------
  // Linux application launch (WSLg GUI or WryxSH CLI session)
  // -------------------------------------------------------------------------
  const launchLinux = useCallback(
    (packageName: string, distroOverride?: string) => {
      if (!isValidDebianPackageName(packageName)) {
        notifySystem('Launch error', 'Invalid Ubuntu package name', 'high');
        return;
      }
      const distro = distroOverride ?? linuxReportRef.current?.distro ?? null;
      if (!isValidLinuxDistroName(distro)) {
        notifySystem('Launch error', 'Check Ubuntu integration before launching Linux applications', 'high');
        return;
      }
      void (async () => {
        try {
          const ready = await ensureCompanionBridgeReady();
          if (!mountedRef.current) return;
          if (!ready.ok) {
            notifySystem('Launch error', ready.error ?? 'WryxBridge companion is not available', 'high');
            return;
          }
          const resolvedResponse = await resolveLinuxApplication(distro, packageName);
          if (!mountedRef.current) return;
          if (!resolvedResponse.ok) {
            notifySystem(
              'Launch error',
              resolvedResponse.error ?? `Unable to resolve ${packageName} inside ${distro}`,
              'high',
            );
            return;
          }
          const resolved = sanitizeResolvedLinuxApp(resolvedResponse.resolved);
          if (!resolved || resolved.packageName !== packageName) {
            notifySystem('Launch error', `Ubuntu did not return valid launch metadata for ${packageName}`, 'high');
            return;
          }
          if (!resolved.installed) {
            notifySystem('Launch error', `${packageName} is not installed in ${distro}`, 'high');
            return;
          }

          if (resolved.guiSupported && resolved.wslgAvailable) {
            const launched = await launchLinuxGuiApplication(distro, packageName);
            if (!mountedRef.current) return;
            if (launched.ok) {
              const info = launched.launch;
              const details = info
                ? ` (${info.status}${typeof info.pid === 'number' ? `, PID ${info.pid}` : ''}${
                    info.launchId ? `, launch ${info.launchId}` : ''
                  })`
                : launched.launchId
                  ? ` (launch ${launched.launchId})`
                  : '';
              notifyApp(
                'wryxpkg',
                'Launched',
                `Launched ${packageName} through WSLg in ${distro}${details}`,
                'normal',
              );
            } else {
              const code = launched.code ? ` (${launched.code})` : '';
              notifySystem(
                'Launch failed',
                `Unable to launch ${packageName} through WSLg${code}: ${launched.error ?? 'unknown error'}`,
                'high',
              );
            }
            return;
          }

          if (resolved.cliCommand && isSafeLinuxCliCommand(resolved.cliCommand)) {
            const command = resolved.cliCommand;
            const token = ++cliTokenRef.current;
            const previous = cliSessionRef.current;
            cliSessionRef.current = null;
            if (previous) {
              try {
                previous.close();
              } catch {
                // Replacing a previous session is best-effort.
              }
            }
            setCliInput('');
            setCliSession({
              name: packageName,
              distro,
              command,
              status: 'connecting',
              lines: [`Opening WryxSH session in ${distro} for ${command}…`],
            });
            const result = await openLinuxSession({
              distro,
              shell: 'bash',
              cols: 100,
              rows: 30,
              onData: (data) => {
                if (token !== cliTokenRef.current) return;
                const text = stripAnsi(data);
                if (!text) return;
                const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
                setCliSession((current) =>
                  current
                    ? { ...current, lines: appendBoundedCliLines(current.lines, lines) }
                    : current,
                );
              },
              onExit: (exitCode, signal) => {
                if (token !== cliTokenRef.current) return;
                cliSessionRef.current = null;
                const exitLine = `[session ended${exitCode !== null ? ` · exit code ${exitCode}` : ''}${
                  signal ? ` · signal ${signal}` : ''
                }]`;
                setCliSession((current) =>
                  current
                    ? {
                        ...current,
                        status: 'closed',
                        lines: appendBoundedCliLines(current.lines, [exitLine]),
                      }
                    : current,
                );
              },
            });
            if (!mountedRef.current || token !== cliTokenRef.current) {
              if (result.ok) {
                try {
                  result.session.close();
                } catch {
                  // Session belongs to a closed window; cleanup is best-effort.
                }
              }
              return;
            }
            if (!result.ok) {
              const message = result.error || 'Unable to open a WSL shell session';
              setCliSession((current) =>
                current
                  ? {
                      ...current,
                      status: 'error',
                      error: message,
                      lines: appendBoundedCliLines(current.lines, [`[session failed: ${message}]`]),
                    }
                  : current,
              );
              notifySystem('Launch failed', `Unable to launch ${packageName}: ${message}`, 'high');
              return;
            }
            const session = result.session;
            cliSessionRef.current = session;
            setCliSession((current) =>
              current
                ? {
                    ...current,
                    status: 'running',
                    pty: session.pty,
                    lines: appendBoundedCliLines(current.lines, [
                      `Connected to ${session.distro} (${session.shell}${
                        session.pty ? ' · real PTY' : ' · stdio pipes'
                      }). Running ${command}.`,
                    ]),
                  }
                : current,
            );
            try {
              session.write(`${command}\n`);
            } catch (error) {
              const message = errorMessage(error);
              setCliSession((current) =>
                current ? { ...current, status: 'error', error: message } : current,
              );
              notifySystem('Launch failed', `Unable to start ${command}: ${message}`, 'high');
            }
            return;
          }

          notifySystem(
            'Launch unavailable',
            resolved.guiSupported
              ? `${packageName} declares a graphical app (${resolved.desktopId ?? 'desktop entry'}), but WSLg is not available in ${distro}.`
              : `${packageName} is installed, but no launchable WSLg GUI or allowed CLI command was found.`,
            'normal',
          );
        } catch (error) {
          if (mountedRef.current) notifySystem('Launch failed', `Unable to launch ${packageName}: ${errorMessage(error)}`, 'high');
        }
      })();
    },
    [],
  );

  const sendCliInput = useCallback((text: string) => {
    const session = cliSessionRef.current;
    if (!session) {
      setCliSession((current) =>
        current
          ? {
              ...current,
              status: 'error',
              error: 'This WryxSH session is no longer open',
            }
          : current,
      );
      return;
    }
    const line = text.replace(/[\r\n]+/g, ' ').trim();
    if (!line) return;
    try {
      session.write(`${line}\n`);
      setCliSession((current) =>
        current
          ? { ...current, lines: appendBoundedCliLines(current.lines, [`$ ${line}`]) }
          : current,
      );
    } catch (error) {
      const message = errorMessage(error);
      setCliSession((current) =>
        current ? { ...current, status: 'error', error: message } : current,
      );
    }
  }, []);

  const closeCliSession = useCallback(() => {
    cliTokenRef.current += 1;
    const session = cliSessionRef.current;
    cliSessionRef.current = null;
    if (session) {
      try {
        session.close();
      } catch {
        // Closing a dead PTY session is best-effort.
      }
    }
    setCliInput('');
    setCliSession(null);
  }, []);

  // -------------------------------------------------------------------------
  // Dialogs, tabs and effects
  // -------------------------------------------------------------------------
  const closeConfirm = useCallback(() => {
    if (confirmBusy) return;
    setConfirmModal(null);
  }, [confirmBusy]);

  const runConfirm = useCallback(() => {
    const modal = confirmModal;
    if (!modal || confirmBusy) return;
    setConfirmBusy(true);
    void (async () => {
      try {
        await modal.onConfirm();
      } catch (error) {
        if (mountedRef.current) notify(errorMessage(error));
      } finally {
        if (mountedRef.current) {
          setConfirmBusy(false);
          setConfirmModal((current) => (current === modal ? null : current));
        }
      }
    })();
  }, [confirmBusy, confirmModal, notify]);

  const setActiveTab = useCallback(
    (tab: WryxPkgTab) => {
      setActiveTabState(tab);
      closeDetail();
      if (tab === 'updates') {
        const report = linuxReportRef.current;
        if (
          !linuxUpdatesLoaded &&
          !linuxUpdatesLoading &&
          report?.distro &&
          report.environment?.aptAvailable &&
          linuxSettingsRef.current.checkUpdatesOnOpen
        ) {
          refreshLinuxUpdates(report.distro);
        }
      }
    },
    [closeDetail, linuxUpdatesLoaded, linuxUpdatesLoading, refreshLinuxUpdates],
  );

  // The target only changes when a different application is launched (or a
  // failed launch is retried); status transitions (starting → running/error)
  // must never unmount the mounted React root. Starting is deferred one task
  // so React StrictMode's probe cleanup cancels the first pass before any
  // runtime Process/bundle is created.
  useEffect(() => {
    const app = runningApp;
    if (!app || app.status !== 'starting') return;
    const appId = app.appId;
    const name = app.name;
    let cancelled = false;
    let started = false;
    let container: HTMLDivElement | null = null;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      container = runningContainerRef.current;
      if (!container) {
        setRunning({
          appId,
          name,
          status: 'error',
          error: 'The WryxOS runtime mount container is not available',
        });
        return;
      }
      const host = container;
      started = true;
      void (async () => {
        try {
          await runApplication(appId, { mountElement: host });
          if (cancelled) {
            unmountReactApp(host);
            return;
          }
          const latest = runningAppRef.current;
          if (latest && latest.appId === appId) {
            setRunning({ ...latest, status: 'running' });
          }
        } catch (error) {
          if (cancelled) return;
          const message = errorMessage(error);
          const latest = runningAppRef.current;
          if (latest && latest.appId === appId) {
            setRunning({ ...latest, status: 'error', error: message });
          }
          notify(`Failed to launch ${name}: ${message}`);
        }
      })();
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (started && container) unmountReactApp(container);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runningApp?.appId, runningLaunchNonce]);

  launchWryxosRef.current = launchWryxos;

  // Mount lifecycle: restore persisted WryxOS packages once, load catalog and
  // subscriptions, then honor any pending launcher hand-off. No polling.
  useEffect(() => {
    mountedRef.current = true;
    readyRef.current = false;
    let cancelled = false;

    const unsubQueue = subscribePkgQueue(() => {
      if (!cancelled) setQueueTasks(getPkgQueueTasks());
    });
    const unsubStatus = onStatusChange((status) => {
      if (!cancelled) setCompanionStatus(status);
    });
    const unsubLaunch = subscribeWryxosAppLaunch(() => {
      if (cancelled || !readyRef.current) return;
      const pending = consumePendingWryxosAppLaunch();
      if (pending) launchWryxosRef.current(pending);
    });

    setQueueTasks(getPkgQueueTasks());
    setHistory(getPkgHistory());
    setSettings(getWryxPkgSettings());
    setLinuxSettings(getLinuxSettings());
    refreshCatalog(false);

    void (async () => {
      try {
        await packageManager.initialize();
      } catch (error) {
        if (!cancelled) {
          notify(`Unable to restore installed WryxOS applications: ${errorMessage(error)}`);
        }
      }
      if (cancelled) return;
      refreshInstalled();
      refreshHistory();
      if (settingsRef.current.checkWryxosUpdatesOnOpen) refreshWryxosUpdates();
      readyRef.current = true;
      const pending = consumePendingWryxosAppLaunch();
      if (pending) launchWryxosRef.current(pending);
    })();

    return () => {
      cancelled = true;
      readyRef.current = false;
      mountedRef.current = false;
      unsubQueue();
      unsubStatus();
      unsubLaunch();

      cliTokenRef.current += 1;
      const session = cliSessionRef.current;
      cliSessionRef.current = null;
      if (session) {
        try {
          session.close();
        } catch {
          // Unmount cleanup is best-effort.
        }
      }
      const resolver = passwordResolverRef.current;
      passwordResolverRef.current = null;
      if (resolver) resolver.resolve(null);
      const container = runningContainerRef.current;
      if (container) unmountReactApp(container);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasActiveQueueTasks = queueTasks.some((task) => isActiveStage(task.stage));
  useEffect(() => {
    if (!hasActiveQueueTasks) return;
    const timer = window.setInterval(() => setQueueTick((tick) => tick + 1), 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveQueueTasks]);

  const cliLineCount = cliSession?.lines.length ?? 0;
  useEffect(() => {
    if (!cliLineCount) return;
    const output = cliOutputRef.current;
    if (output) output.scrollTop = output.scrollHeight;
  }, [cliLineCount, cliSession?.status]);

  const cliStatus = cliSession?.status;
  useEffect(() => {
    if (cliStatus === 'running') cliInputRef.current?.focus();
  }, [cliStatus]);

  // -------------------------------------------------------------------------
  // Controller object shared with the subviews
  // -------------------------------------------------------------------------
  const controller: WryxPkgController = {
    activeTab,
    setActiveTab,

    detail,
    openWryxosDetail,
    openLinuxDetail,
    closeDetail,
    detailLoading,
    detailError,
    refreshDetail,

    catalog,
    catalogLoading,
    catalogError,
    refreshCatalog,
    wryxosQuery,
    setWryxosQuery,
    wryxosCategory,
    setWryxosCategory,

    installedPackages,
    wryxosUpdates,
    wryxosUpdatesLoading,
    wryxosUpdatesError,
    refreshWryxosUpdates,

    linuxReport,
    linuxLoading,
    linuxError,
    refreshLinuxEnvironment,
    linuxInstalled,
    linuxInstalledLoading,
    linuxInstalledError,
    refreshLinuxInstalled,
    linuxSearchQuery,
    setLinuxSearchQuery,
    linuxSearchResults,
    linuxSearching,
    linuxSearchError,
    searchLinux,
    linuxUpdates,
    linuxUpdatesLoading,
    linuxUpdatesError,
    linuxUpdatesLoaded,
    refreshLinuxUpdates,
    linuxSources,
    linuxSourcesLoading,
    linuxSourcesLoaded,
    linuxSourcesError,
    refreshLinuxSources,
    linuxInstalledQuery,
    setLinuxInstalledQuery,
    linuxInstalledLimit,
    showMoreLinuxInstalled,

    installedQuery,
    setInstalledQuery,
    installedOriginFilter,
    setInstalledOriginFilter,
    unifiedInstalled,

    queueTasks,
    history,
    refreshHistory,
    clearHistory,
    cancelTask,
    clearFinishedTasks,
    queueTick,

    settings,
    updateSettings,
    linuxSettings,
    updateLinuxSettings,
    wryxosStorage,
    linuxStorage,
    linuxStorageLoading,
    linuxStorageError,
    refreshLinuxStorage,
    clearRegistryCacheAndRefresh,

    installWryxos,
    updateWryxos,
    uninstallWryxos,
    enableWryxos,
    disableWryxos,
    launchWryxos,
    verifyWryxos,
    togglePermission,
    resetAppPermissions,
    isPermissionGranted,
    permissionRevision,

    beginLinuxAction,
    launchLinux,

    companionStatus,

    runningApp,
    closeRunningApp,
    cliSession,
    sendCliInput,
    closeCliSession,

    confirmModal,
    closeConfirm,
    passwordModal,
    submitPassword,
    cancelPassword,

    metadataFor,
    actionLabel,
  };

  const renderActiveView = () => {
    if (detail) return <DetailsView pkg={controller} />;
    switch (activeTab) {
      case 'discover':
        return <DiscoverView pkg={controller} />;
      case 'wryxos':
        return <WryxosCatalogView pkg={controller} />;
      case 'linux':
        return <LinuxView pkg={controller} />;
      case 'installed':
        return <InstalledView pkg={controller} />;
      case 'updates':
        return <UpdatesView pkg={controller} />;
      case 'queue':
        return <QueueView pkg={controller} />;
      case 'history':
        return <HistoryView pkg={controller} />;
      case 'sources':
        return <SourcesView pkg={controller} />;
      case 'settings':
        return <SettingsView pkg={controller} />;
      default:
        return null;
    }
  };

  const bridgeLabel = companionStatus.connected
    ? companionStatus.paired
      ? 'WryxBridge connected & paired'
      : 'WryxBridge connected, not paired'
    : 'WryxBridge offline';
  const bridgeTone: 'ok' | 'warn' | 'muted' = companionStatus.connected
    ? companionStatus.paired
      ? 'ok'
      : 'warn'
    : 'muted';
  const activeQueueCount = queueTasks.filter((task) => isActiveStage(task.stage)).length;

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-dark-surface" data-wryxpkg-window="true">
      <div className="shrink-0 px-gutter-sm pt-gutter-sm pb-gutter-xs border-b border-dark-outline-variant/40 bg-dark-surface-container/60 flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <div className="flex items-center gap-gutter-xs min-w-0">
            <span className="material-symbols-outlined text-headline-sm text-dark-primary shrink-0" aria-hidden="true">
              deployed_code
            </span>
            <div className="min-w-0">
              <h1 className="font-headline text-headline-sm text-dark-on-surface leading-tight">WryxPKG</h1>
              <p className="font-body text-body-xs text-dark-on-surface-variant truncate">
                Unified WryxOS and Ubuntu APT application manager
              </p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <StatusPill tone={bridgeTone}>{bridgeLabel}</StatusPill>
            <StatusPill tone="muted">WryxOS installed: {installedPackages.length}</StatusPill>
            {activeQueueCount > 0 && <StatusPill tone="warn">{activeQueueCount} active task{activeQueueCount === 1 ? '' : 's'}</StatusPill>}
          </div>
        </div>
        <div
          role="tablist"
          aria-label="WryxPKG sections"
          className="flex items-center gap-1 overflow-x-auto pb-1"
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-t-md border-b-2 font-label text-label-sm whitespace-nowrap transition-colors ${
                  selected
                    ? 'border-dark-primary bg-dark-primary-container/25 text-dark-primary'
                    : 'border-transparent text-dark-on-surface-variant hover:text-dark-on-surface hover:bg-dark-surface-container-high/60'
                }`}
              >
                <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                  {tab.icon}
                </span>
                {tab.label}
                {tab.id === 'queue' && activeQueueCount > 0 && (
                  <span className="ml-0.5 px-1 rounded-full bg-warning/20 text-warning font-mono text-mono-xs">
                    {activeQueueCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="flex-1 min-h-0 overflow-y-auto px-gutter-sm py-gutter-sm"
        role="tabpanel"
        data-wryxpkg-panel={detail ? 'details' : activeTab}
      >
        {renderActiveView()}
      </div>

      {/* RUNNING WRYXOS APPLICATION SURFACE */}
      {runningApp && (
        <div
          className="absolute inset-0 z-40 flex flex-col bg-dark-surface"
          role="dialog"
          aria-modal="true"
          aria-label={`${runningApp.name} running in the WryxOS runtime`}
        >
          <div className="shrink-0 flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs border-b border-dark-outline-variant/50 bg-dark-surface-container">
            <div className="flex items-center gap-gutter-xs min-w-0 flex-wrap">
              <span className="material-symbols-outlined text-body-md text-dark-primary shrink-0" aria-hidden="true">
                deployed_code
              </span>
              <span className="font-title text-title-xs text-dark-on-surface truncate">{runningApp.name}</span>
              <OriginBadge origin="wryxos" />
              <StatusPill
                tone={
                  runningApp.status === 'running' ? 'ok' : runningApp.status === 'error' ? 'bad' : 'warn'
                }
              >
                {runningApp.status === 'running'
                  ? 'Running'
                  : runningApp.status === 'error'
                    ? 'Launch failed'
                    : 'Starting…'}
              </StatusPill>
            </div>
            <PkgButton small onClick={closeRunningApp}>
              Close application
            </PkgButton>
          </div>
          {runningApp.status === 'starting' && (
            <div className="shrink-0 px-gutter-sm py-gutter-xs">
              <IndeterminateBar label="Loading the application bundle from WryxFS and mounting it in the WryxOS runtime…" />
            </div>
          )}
          {runningApp.status === 'error' && (
            <div className="shrink-0 p-gutter-sm">
              <ErrorNotice message={runningApp.error ?? 'The WryxOS runtime could not launch this application.'} />
            </div>
          )}
          <div
            ref={runningContainerRef}
            aria-label={`${runningApp.name} application surface`}
            className={`flex-1 min-h-0 overflow-auto ${runningApp.status === 'error' ? 'hidden' : ''}`}
          />
        </div>
      )}

      {/* LINUX CLI SESSION (WryxSH) */}
      {cliSession && (
        <div
          className="absolute inset-0 z-40 flex flex-col bg-dark-surface-container-lowest"
          role="dialog"
          aria-modal="true"
          aria-label={`WryxSH Linux CLI session for ${cliSession.name}`}
        >
          <div className="shrink-0 flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs border-b border-dark-outline-variant/50 bg-dark-surface-container">
            <div className="flex items-center gap-gutter-xs min-w-0 flex-wrap">
              <span className="material-symbols-outlined text-body-md text-success shrink-0" aria-hidden="true">
                terminal
              </span>
              <span className="font-title text-title-xs text-dark-on-surface truncate">{cliSession.name}</span>
              <OriginBadge origin="linux" />
              <span className="font-mono text-mono-xs text-dark-on-surface-variant truncate">
                {cliSession.distro} · {cliSession.command}
              </span>
              <StatusPill
                tone={
                  cliSession.status === 'running'
                    ? 'ok'
                    : cliSession.status === 'error'
                      ? 'bad'
                      : cliSession.status === 'closed'
                        ? 'warn'
                        : 'muted'
                }
              >
                {cliSession.status === 'running'
                  ? cliSession.pty
                    ? 'Running · PTY'
                    : 'Running · pipes'
                  : cliSession.status === 'connecting'
                    ? 'Opening WryxSH session…'
                    : cliSession.status === 'closed'
                      ? 'Session ended'
                      : 'Session error'}
              </StatusPill>
            </div>
            <PkgButton small onClick={closeCliSession}>
              Close session
            </PkgButton>
          </div>
          <div
            ref={cliOutputRef}
            className="flex-1 min-h-0 overflow-auto p-gutter-sm font-mono text-mono-xs leading-relaxed text-dark-on-surface whitespace-pre-wrap break-words bg-dark-surface-container-lowest"
            aria-live="polite"
          >
            {cliSession.lines.length === 0 ? (
              <span className="text-dark-on-surface-variant">Waiting for WryxSH output…</span>
            ) : (
              cliSession.lines.map((line, index) => (
                <div key={`${index}-${line.slice(0, 24)}`}>{line || '\u00a0'}</div>
              ))
            )}
          </div>
          {cliSession.error && (
            <div className="shrink-0 px-gutter-sm py-gutter-xs">
              <ErrorNotice message={cliSession.error} />
            </div>
          )}
          <form
            className="shrink-0 flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs border-t border-dark-outline-variant/50 bg-dark-surface-container"
            onSubmit={(event) => {
              event.preventDefault();
              const value = cliInput;
              setCliInput('');
              sendCliInput(value);
            }}
          >
            <span className="font-mono text-mono-xs text-success" aria-hidden="true">
              $
            </span>
            <input
              ref={cliInputRef}
              type="text"
              value={cliInput}
              onChange={(event) => setCliInput(event.target.value)}
              disabled={cliSession.status !== 'running'}
              placeholder={
                cliSession.status === 'running'
                  ? `Input for ${cliSession.name} in the ${cliSession.distro} WryxSH session…`
                  : cliSession.status === 'connecting'
                    ? 'Opening WryxSH session…'
                    : 'This session is not accepting input'
              }
              aria-label={`Send input to ${cliSession.name}`}
              className="flex-1 min-w-0 px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none focus:border-dark-primary disabled:opacity-50"
            />
            <PkgButton
              small
              type="submit"
              variant="primary"
              disabled={cliSession.status !== 'running' || cliInput.length === 0}
            >
              Send
            </PkgButton>
          </form>
        </div>
      )}

      {/* CONFIRMATION DIALOG */}
      {confirmModal && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-gutter-md"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              closeConfirm();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wryxpkg-confirm-title"
            className="w-full max-w-md rounded-lg bg-dark-surface-container border border-dark-outline-variant/60 shadow-2xl p-gutter-md flex flex-col gap-gutter-sm"
          >
            <div className="flex items-start gap-gutter-sm">
              <span
                className={`material-symbols-outlined text-headline-sm shrink-0 ${
                  confirmModal.danger ? 'text-danger' : 'text-dark-primary'
                }`}
                aria-hidden="true"
              >
                {confirmModal.danger ? 'warning' : 'help'}
              </span>
              <div className="min-w-0">
                <h2 id="wryxpkg-confirm-title" className="font-title text-title-sm text-dark-on-surface">
                  {confirmModal.title}
                </h2>
                <p className="font-body text-body-xs text-dark-on-surface-variant mt-1 whitespace-pre-wrap break-words">
                  {confirmModal.body}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-gutter-xs flex-wrap">
              <PkgButton small autoFocus onClick={closeConfirm} disabled={confirmBusy}>
                Cancel
              </PkgButton>
              <PkgButton
                small
                variant={confirmModal.danger ? 'danger' : 'primary'}
                onClick={runConfirm}
                disabled={confirmBusy}
              >
                {confirmBusy ? 'Working…' : confirmModal.confirmLabel}
              </PkgButton>
            </div>
          </div>
        </div>
      )}

      {/* ONE-TIME SUDO PASSWORD DIALOG */}
      {passwordModal && (
        <PasswordDialog
          modal={passwordModal}
          onSubmit={submitPassword}
          onCancel={cancelPassword}
        />
      )}

      {/* TOAST */}
    </div>
  );
};
