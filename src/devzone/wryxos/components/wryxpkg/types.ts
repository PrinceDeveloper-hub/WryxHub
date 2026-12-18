//! Shared types for the WryxPKG application window and its subviews.

import type {
  CompanionStatus,
  LinuxEnvironmentReport,
  LinuxInstalledRecord,
  LinuxPackageBridgeResponse,
  LinuxPackageInfo,
  LinuxSettings,
  LinuxStorageInfo,
  PackageInfo,
  PackageMetadata,
  PackageRegistryEntry,
  PackageUpdateInfo,
  PackageLifecycleStage,
  PkgHistoryEntry,
  PkgOrigin,
  PkgQueueTask,
  PkgAction,
  UnifiedInstalledItem,
  WryxPkgSettings,
  WryxPkgStorageSummary,
} from '../../system';

export type {
  LinuxInstalledRecord,
  LinuxPackageBridgeResponse,
  PackageLifecycleStage,
  PackageMetadata,
  UnifiedInstalledItem,
};

export type WryxPkgTab =
  | 'discover'
  | 'wryxos'
  | 'linux'
  | 'installed'
  | 'updates'
  | 'queue'
  | 'history'
  | 'sources'
  | 'settings';

export interface WryxosDetailTarget {
  origin: 'wryxos';
  appId: string;
  entry?: PackageRegistryEntry;
  metadata: PackageMetadata;
}

export interface LinuxInstalledSummary {
  name: string;
  version: string;
  architecture: string;
  summary: string;
}

export interface LinuxDetailTarget {
  origin: 'linux';
  distro: string;
  name: string;
  info?: LinuxPackageInfo;
  entryDescription?: string;
  installedRecord?: LinuxInstalledSummary;
}

export type PkgDetailTarget = WryxosDetailTarget | LinuxDetailTarget;

export interface LinuxSearchItem {
  name: string;
  description: string;
}

export interface AptUpdateItem {
  name: string;
  currentVersion: string;
  candidateVersion: string;
}

export interface LinuxPrivilegedActionSpec {
  action: 'install' | 'remove' | 'upgrade' | 'update_index' | 'clean_cache';
  distro: string;
  packageName?: string;
  name: string;
  version?: string;
}

export interface RunningWryxosApp {
  appId: string;
  name: string;
  status: 'starting' | 'running' | 'error';
  error?: string;
}

export interface CliSessionState {
  name: string;
  distro: string;
  command: string;
  status: 'connecting' | 'running' | 'closed' | 'error';
  pty?: boolean;
  error?: string;
  lines: string[];
}

export interface ConfirmModalState {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

export interface PasswordModalState {
  spec: LinuxPrivilegedActionSpec;
  error?: string;
}

export interface WryxPkgController {
  activeTab: WryxPkgTab;
  setActiveTab: (tab: WryxPkgTab) => void;

  detail: PkgDetailTarget | null;
  openWryxosDetail: (appId: string, entry?: PackageRegistryEntry) => void;
  openLinuxDetail: (
    name: string,
    options?: {
      distro?: string;
      info?: LinuxPackageInfo;
      description?: string;
      installedRecord?: LinuxInstalledSummary;
    },
  ) => void;
  closeDetail: () => void;
  detailLoading: boolean;
  detailError?: string;
  refreshDetail: () => void;

  // Catalog
  catalog: PackageRegistryEntry[];
  catalogLoading: boolean;
  catalogError?: string;
  refreshCatalog: (force?: boolean) => void;
  wryxosQuery: string;
  setWryxosQuery: (query: string) => void;
  wryxosCategory: string;
  setWryxosCategory: (category: string) => void;

  // Installed / updates
  installedPackages: PackageInfo[];
  wryxosUpdates: PackageUpdateInfo[];
  wryxosUpdatesLoading: boolean;
  wryxosUpdatesError?: string;
  refreshWryxosUpdates: () => void;

  // Linux
  linuxReport: LinuxEnvironmentReport | null;
  linuxLoading: boolean;
  linuxError?: string;
  refreshLinuxEnvironment: (preferred?: string) => void;
  linuxInstalled: LinuxInstalledRecord[];
  linuxInstalledLoading: boolean;
  linuxInstalledError?: string;
  refreshLinuxInstalled: () => void;
  linuxSearchQuery: string;
  setLinuxSearchQuery: (query: string) => void;
  linuxSearchResults: LinuxSearchItem[];
  linuxSearching: boolean;
  linuxSearchError?: string;
  searchLinux: () => void;
  linuxUpdates: AptUpdateItem[];
  linuxUpdatesLoading: boolean;
  linuxUpdatesError?: string;
  linuxUpdatesLoaded: boolean;
  refreshLinuxUpdates: () => void;
  linuxSources: Array<{ file: string; line: string }>;
  linuxSourcesLoading: boolean;
  linuxSourcesLoaded: boolean;
  linuxSourcesError?: string;
  refreshLinuxSources: () => void;
  linuxInstalledQuery: string;
  setLinuxInstalledQuery: (query: string) => void;
  linuxInstalledLimit: number;
  showMoreLinuxInstalled: () => void;

  // Unified installed library
  installedQuery: string;
  setInstalledQuery: (query: string) => void;
  installedOriginFilter: 'all' | PkgOrigin;
  setInstalledOriginFilter: (filter: 'all' | PkgOrigin) => void;
  unifiedInstalled: UnifiedInstalledItem[];

  // Queue / history
  queueTasks: PkgQueueTask[];
  history: PkgHistoryEntry[];
  refreshHistory: () => void;
  clearHistory: () => void;
  cancelTask: (id: string) => void;
  clearFinishedTasks: () => void;
  queueTick: number;

  // Settings / storage
  settings: WryxPkgSettings;
  updateSettings: (patch: Partial<WryxPkgSettings>) => void;
  linuxSettings: LinuxSettings;
  updateLinuxSettings: (patch: Partial<LinuxSettings>) => void;
  wryxosStorage: WryxPkgStorageSummary;
  linuxStorage: LinuxStorageInfo | null;
  linuxStorageLoading: boolean;
  linuxStorageError?: string;
  refreshLinuxStorage: () => void;
  clearRegistryCacheAndRefresh: () => void;

  // WryxOS actions
  installWryxos: (entry: PackageRegistryEntry) => void;
  updateWryxos: (appId: string) => void;
  uninstallWryxos: (appId: string) => void;
  enableWryxos: (appId: string) => void;
  disableWryxos: (appId: string) => void;
  launchWryxos: (appId: string) => void;
  verifyWryxos: (appId: string) => Promise<{ verified: boolean; error?: string }>;
  togglePermission: (appId: string, permission: string, granted: boolean) => void;
  resetAppPermissions: (appId: string) => void;
  isPermissionGranted: (appId: string, permission: string) => boolean;
  permissionRevision: number;

  // Linux actions
  beginLinuxAction: (spec: LinuxPrivilegedActionSpec) => void;
  launchLinux: (packageName: string, distroOverride?: string) => void;

  // Companion
  companionStatus: CompanionStatus;

  // Launch bridges
  runningApp: RunningWryxosApp | null;
  closeRunningApp: () => void;
  cliSession: CliSessionState | null;
  sendCliInput: (text: string) => void;
  closeCliSession: () => void;

  // Feedback / dialogs
  toast: string | null;
  notify: (message: string) => void;
  confirmModal: ConfirmModalState | null;
  closeConfirm: () => void;
  passwordModal: PasswordModalState | null;
  submitPassword: (password: string) => Promise<string | null>;
  cancelPassword: () => void;

  // Helpers available to views
  metadataFor: (entry: PackageRegistryEntry) => PackageMetadata;
  actionLabel: (action: PkgAction) => string;
}

export type WryxPkgStage = PackageLifecycleStage;
