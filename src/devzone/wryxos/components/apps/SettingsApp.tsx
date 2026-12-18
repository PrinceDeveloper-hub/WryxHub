import React, { useEffect, useState } from 'react';
import { WindowLayoutMode } from '../../types/wryxos';
import { getStatus, setBackend, isLocalFolderSupported } from '../../storage';
import {
  packageManager,
  PackageInfo,
  PackageSearchResult,
  getNetworkConfig,
  getRecoveryConfig,
  getSecurityConfig,
  isOnline,
  getNetworkStats,
  createRecoveryPoint,
  getRecoveryPoints,
  restoreRecoveryPoint,
  verifyIntegrity,
  startIntegrityChecks,
  stopIntegrityChecks,
  isRecoveryInProgress,
  attemptAutoRecovery,
  exportRecoveryData,
  getAuditLog,
  getAllPolicies,
  getMounts,
  getRegistryStatus,
  type MountInfo,
  getSecurityHeaders,
  generateCspNonce,
  getStatus as getCompanionStatus,
  onStatusChange,
  listWslDistros,
  ensurePaired,
  type CompanionStatus,
  type WslDistro,
} from '../../system';
import * as offline from '../../system/offline';

interface SettingsAppProps {
  scrimLevel: 'subtle' | 'deep';
  onToggleScrim: () => void;
  layoutMode: WindowLayoutMode;
  onSelectLayout: (mode: WindowLayoutMode) => void;
  /** Tab opened on mount (Recovery/Safe boot open diagnostics directly). */
  initialTab?: SettingsTab;
  /** Open the unified WryxPKG application manager window. */
  onOpenWryxPkg?: () => void;
}

type SettingsTab = 'appearance' | 'storage' | 'packages' | 'network' | 'offline' | 'recovery' | 'security' | 'system';

export const SettingsApp: React.FC<SettingsAppProps> = ({
  scrimLevel,
  onToggleScrim,
  layoutMode,
  onSelectLayout,
  initialTab,
  onOpenWryxPkg,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab ?? 'appearance');
  const [storageStatus, setStorageStatus] = useState<{
    backend: string;
    available: boolean;
    quota?: number;
    usage?: number;
    permissionState?: string;
    localFolderSupported: boolean;
  } | null>(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [mounts, setMounts] = useState<MountInfo[]>([]);
  const [packages, setPackages] = useState<PackageInfo[]>([]);
  const [packageBusy, setPackageBusy] = useState(false);
  const [packageSearch, setPackageSearch] = useState('');
  const [searchResults, setSearchResults] = useState<PackageSearchResult['packages']>([]);
  const [searching, setSearching] = useState(false);
  const [networkOnline, setNetworkOnline] = useState(true);
  const [networkStats, setNetworkStats] = useState<any>(null);
  const [offlineConfig, setOfflineConfig] = useState<any>(null);
  const [swRegistered, setSwRegistered] = useState(false);
  const [cacheSize, setCacheSize] = useState(0);
  const [recoveryPoints, setRecoveryPoints] = useState<any[]>([]);
  const [recoveryInProgress, setRecoveryInProgress] = useState(false);
  const [integrityReport, setIntegrityReport] = useState<any>(null);
  const [integrityRunning, setIntegrityRunning] = useState(false);
  const [auditLog, setAuditLog] = useState<any[]>([]);
  const [securityConfig, setSecurityConfig] = useState<any>(null);
  const [companionStatus, setCompanionStatus] = useState<CompanionStatus>(() =>
    getCompanionStatus(),
  );
  const [wslInfo, setWslInfo] = useState<{
    loading: boolean;
    available: boolean;
    distros: WslDistro[];
    error?: string;
  } | null>(null);

  const refreshCacheSize = async () => {
    setCacheSize(await offline.getCacheSize());
  };

  useEffect(() => {
    refreshStorageStatus();
    refreshPackages();
    refreshNetworkStatus();
    refreshOfflineStatus();
    refreshRecoveryStatus();
    refreshSecurityStatus();

    const unsubOnline = offline.onOnlineChange(setNetworkOnline);
    const networkInterval = setInterval(refreshNetworkStats, 5000);
    const offlineInterval = setInterval(refreshCacheSize, 10000);
    const disposeSyncHandler = offline.registerSyncHandler('settings:sync-check', async () => {
      const response = await fetch('/', { method: 'HEAD' });
      if (!response.ok) throw new Error(`Sync check failed: ${response.status}`);
    });

    return () => {
      unsubOnline();
      disposeSyncHandler();
      clearInterval(networkInterval);
      clearInterval(offlineInterval);
    };
  }, []);

  const refreshStorageStatus = async () => {
    try {
      const status = await getStatus();
      setStorageStatus({
        backend: status.backend,
        available: status.available,
        quota: status.quota,
        usage: status.usage,
        permissionState: status.permissionState,
        localFolderSupported: isLocalFolderSupported(),
      });
      setMounts(await getMounts());
    } catch {
      setStorageStatus(null);
      setMounts([]);
    }
  };

  const refreshPackages = async () => {
    try {
      await packageManager.initialize();
      const installed = packageManager.getAllInstalled();
      setPackages(installed);
    } catch {
      setPackages([]);
    }
  };

  const refreshNetworkStatus = async () => {
    setNetworkOnline(isOnline());
    setNetworkStats(getNetworkStats());
  };

  const refreshNetworkStats = async () => {
    setNetworkStats(getNetworkStats());
  };

  const refreshOfflineStatus = async () => {
    setOfflineConfig(offline.getOfflineConfig());
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      setSwRegistered(!!reg);
    }
    setCacheSize(await offline.getCacheSize());
  };

  const refreshRecoveryStatus = async () => {
    setRecoveryPoints(getRecoveryPoints());
    setRecoveryInProgress(isRecoveryInProgress());
  };

  const refreshSecurityStatus = async () => {
    setAuditLog(getAuditLog(50));
    setSecurityConfig(getSecurityConfig());
  };

  const refreshWslStatus = async () => {
    setWslInfo((prev) => ({
      loading: true,
      available: prev?.available ?? false,
      distros: prev?.distros ?? [],
      error: prev?.error,
    }));
    const result = await listWslDistros();
    setWslInfo({
      loading: false,
      available: result.available,
      distros: result.distros,
      error: result.error,
    });
  };

  const handlePairCompanion = async () => {
    const result = await ensurePaired();
    if (!result.success) {
      setWslInfo({
        loading: false,
        available: false,
        distros: [],
        error: result.error ?? 'Pairing failed',
      });
    }
  };

  useEffect(() => {
    const unsubscribe = onStatusChange((status) => setCompanionStatus(status));
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (activeTab !== 'system') return;
    if (!companionStatus.connected || !companionStatus.paired) {
      setWslInfo(null);
      return;
    }
    void refreshWslStatus();
  }, [activeTab, companionStatus.connected, companionStatus.paired]);

  const handleBackendChange = async (backend: 'local-folder' | 'opfs' | 'indexeddb') => {
    setStorageBusy(true);
    try {
      await setBackend(backend);
      await refreshStorageStatus();
    } catch (error) {
      alert(`Failed to switch storage: ${error}`);
    } finally {
      setStorageBusy(false);
    }
  };

  const handlePackageSearch = async (query: string) => {
    setPackageSearch(query);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const result = await packageManager.search(query);
      setSearchResults(result.packages);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleInstall = async (name: string, version?: string) => {
    setPackageBusy(true);
    try {
      const result = await packageManager.install(name, version);
      if (result.success) {
        await refreshPackages();
      } else {
        alert(`Install failed: ${result.error}`);
      }
    } catch (error) {
      alert(`Install failed: ${error}`);
    } finally {
      setPackageBusy(false);
    }
  };

  const handleUninstall = async (name: string) => {
    if (!confirm(`Uninstall ${name}? This will remove all its files.`)) return;
    setPackageBusy(true);
    try {
      await packageManager.uninstall(name);
      await refreshPackages();
    } catch (error) {
      alert(`Uninstall failed: ${error}`);
    } finally {
      setPackageBusy(false);
    }
  };

  const handleUpdate = async (name: string) => {
    setPackageBusy(true);
    try {
      const result = await packageManager.update(name);
      if (result.success && result.warnings.length === 0) {
        await refreshPackages();
      } else if (!result.success) {
        alert(`Update failed: ${result.error}`);
      }
    } catch (error) {
      alert(`Update failed: ${error}`);
    } finally {
      setPackageBusy(false);
    }
  };

  const handleEnable = async (name: string) => {
    try {
      await packageManager.enable(name);
      await refreshPackages();
    } catch (error) {
      alert(`Enable failed: ${error}`);
    }
  };

  const handleDisable = async (name: string) => {
    try {
      await packageManager.disable(name);
      await refreshPackages();
    } catch (error) {
      alert(`Disable failed: ${error}`);
    }
  };

  const handleSwRegister = async () => {
    try {
      const registration = await offline.registerServiceWorker();
      if (!registration) {
        setSwRegistered(false);
        alert(
          import.meta.env.DEV
            ? 'Service Worker caching is disabled in the Vite dev server. Use a production build to test offline caching.'
            : 'Service Worker registration is unavailable or failed in this browser context',
        );
        return;
      }
      setSwRegistered(true);
      alert('Service Worker registered successfully');
    } catch (error) {
      setSwRegistered(false);
      alert(`Registration failed: ${error}`);
    }
  };

  const handleSwUnregister = async () => {
    try {
      const unregistered = await offline.unregisterServiceWorker();
      if (!unregistered) {
        alert('No registered Service Worker to unregister');
        return;
      }
      setSwRegistered(false);
      alert('Service Worker unregistered');
    } catch (error) {
      alert(`Unregistration failed: ${error}`);
    }
  };

  const handleClearCache = async () => {
    try {
      await offline.clearCache();
      setCacheSize(0);
      alert('Cache cleared');
    } catch (error) {
      alert(`Clear cache failed: ${error}`);
    }
  };

  const handleQueueSync = () => {
    offline.queueSyncTask({
      type: 'custom',
      payload: { handler: 'settings:sync-check' },
      maxRetries: 3,
    });
    alert('Sync check queued (runs against the current origin when online)');
  };

  const handleCreateRecoveryPoint = async () => {
    try {
      const point = await createRecoveryPoint('Manual recovery point');
      setRecoveryPoints(getRecoveryPoints());
      alert(`Recovery point created: ${point.id}`);
    } catch (error) {
      alert(`Failed: ${error}`);
    }
  };

  const handleRestoreRecoveryPoint = async (pointId: string) => {
    if (!confirm('This will restore the system to the selected recovery point. Continue?')) return;
    try {
      await restoreRecoveryPoint(pointId);
      alert('System restored successfully');
    } catch (error) {
      alert(`Restore failed: ${error}`);
    }
  };

  const handleRunIntegrityCheck = async () => {
    setIntegrityRunning(true);
    try {
      const report = await verifyIntegrity();
      setIntegrityReport(report);
      alert(report.healthy ? 'All checks passed!' : `${report.checks.filter((c: any) => !c.passed).length} checks failed`);
    } catch (error) {
      alert(`Integrity check failed: ${error}`);
    } finally {
      setIntegrityRunning(false);
    }
  };

  const handleStartIntegrityChecks = () => {
    startIntegrityChecks();
    alert('Periodic integrity checks started');
  };

  const handleStopIntegrityChecks = () => {
    stopIntegrityChecks();
    alert('Periodic integrity checks stopped');
  };

  const handleAttemptAutoRecovery = async () => {
    setRecoveryInProgress(true);
    try {
      const success = await attemptAutoRecovery();
      alert(success ? 'Auto-recovery successful' : 'Auto-recovery failed');
    } catch (error) {
      alert(`Auto-recovery failed: ${error}`);
    } finally {
      setRecoveryInProgress(false);
      setRecoveryInProgress(isRecoveryInProgress());
    }
  };

  const handleExportRecovery = async () => {
    try {
      const data = await exportRecoveryData();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wryxos-recovery-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert(`Export failed: ${error}`);
    }
  };

  const formatBytes = (bytes?: number) => {
    if (!bytes) return 'Unknown';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };

  const currentBackend = storageStatus?.backend || 'unknown';

  const renderTab = (id: SettingsTab, label: string, icon: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setActiveTab(id)}
      className={`px-gutter-md py-gutter-xs rounded font-label text-label-sm border transition-colors flex items-center gap-gutter-xs ${
        activeTab === id
          ? 'bg-dark-primary-container text-dark-on-primary-container border-dark-primary'
          : 'bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright'
      }`}
    >
      <span className="material-symbols-outlined text-body-sm">{icon}</span>
      {label}
    </button>
  );

  const renderAppearanceTab = () => (
    <>
      <div className="flex items-center justify-between p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
        <div>
          <span className="font-title text-title-sm text-dark-on-surface block">
            Desktop Appearance
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Dark Glassmorphism · Violet/Cobalt ({scrimLevel === 'subtle' ? 'Standard Scrim' : 'Deep Scrim'})
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleScrim}
          className="px-2.5 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-sm text-dark-primary hover:bg-dark-primary-container/40"
        >
          Toggle Scrim
        </button>
      </div>

      <div className="flex items-center justify-between p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
        <div>
          <span className="font-title text-title-sm text-dark-on-surface block">
            WryxOS Sandbox
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Browser tab sandbox · per-account workspace · no KVM/VM or disk encryption
          </span>
        </div>
        <span className="font-mono text-mono-sm text-success">Browser Sandbox</span>
      </div>

      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <span className="font-title text-title-sm text-dark-on-surface block">
          Workspace Layout Presets
        </span>
        <div className="grid grid-cols-2 gap-gutter-xs">
          {(
            [
              { id: 'desktop', label: 'Multi-Window Desktop' },
              { id: 'focused-terminal', label: 'Wryxterm' },
              { id: 'focused-editor', label: 'Code Editor' },
              { id: 'focused-monitor', label: 'System Monitor' },
            ] as const
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectLayout(preset.id)}
              className={`px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors ${
                layoutMode === preset.id
                  ? 'bg-dark-primary-container text-dark-on-primary-container border-dark-primary'
                  : 'bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
          className="w-full py-1.5 rounded bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm hover:opacity-90 transition-opacity"
        >
          Toggle Fullscreen
        </button>
      </div>
    </>
  );

  const renderStorageTab = () => (
    <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
      <span className="font-title text-title-sm text-dark-on-surface block">
        Persistent Storage
      </span>
      <span className="font-body text-body-sm text-dark-on-surface-variant">
        Choose where WryxOS files are persisted. Local folder requires explicit permission.
      </span>

      <div className="grid grid-cols-2 gap-gutter-xs">
        {[
          { id: 'local-folder', label: 'Local Folder (Windows)', desc: 'User-selected folder on disk', available: storageStatus?.localFolderSupported },
          { id: 'opfs', label: 'OPFS (Browser)', desc: 'Origin Private File System', available: true },
          { id: 'indexeddb', label: 'IndexedDB', desc: 'Browser database (snapshot fallback)', available: true },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => handleBackendChange(option.id as any)}
            disabled={storageBusy || currentBackend === option.id || !option.available}
            className={`px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 ${
              currentBackend === option.id
                ? 'bg-dark-primary-container text-dark-on-primary-container border-dark-primary'
                : !option.available
                ? 'bg-dark-surface-container-low text-dark-on-surface-variant border-dark-outline-variant/20 cursor-not-allowed'
                : 'bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright'
            }`}
          >
            <span className="font-title text-title-xs">{option.label}</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">{option.desc}</span>
          </button>
        ))}
      </div>

      {storageStatus && (
        <div className="p-gutter-sm bg-dark-surface-container-low rounded border border-dark-outline-variant/40 flex flex-col gap-1">
          <span className="font-mono text-mono-xs text-dark-on-surface-variant">
            Current: <span className="text-dark-on-surface">{storageStatus.backend}</span>
          </span>
          <span className="font-mono text-mono-xs text-dark-on-surface-variant">
            Status: <span className={storageStatus.available ? 'text-success' : 'text-danger'}>
              {storageStatus.available ? 'Available' : 'Unavailable'}
            </span>
            {storageStatus.permissionState && ` (${storageStatus.permissionState})`}
          </span>
          {storageStatus.quota && (
            <span className="font-mono text-mono-xs text-dark-on-surface-variant">
              Quota: {formatBytes(storageStatus.quota)} · Used: {formatBytes(storageStatus.usage)}
            </span>
          )}
        </div>
      )}

      <div className="p-gutter-sm bg-dark-surface-container-low rounded border border-dark-outline-variant/40 flex flex-col gap-1">
        <span className="font-title text-title-xs text-dark-on-surface">WryxFS Mounts</span>
        {mounts.length === 0 ? (
          <span className="font-mono text-mono-xs text-dark-on-surface-variant">No mount information available</span>
        ) : (
          mounts.map((mount) => (
            <div key={mount.path} className="flex items-center justify-between gap-2 py-0.5">
              <div className="min-w-0">
                <span className="font-mono text-mono-xs text-dark-on-surface">{mount.path}</span>
                <span className="font-body text-body-xs text-dark-on-surface-variant ml-2">{mount.label}</span>
                <span className="font-body text-body-xs text-dark-on-surface-variant block">{mount.detail}</span>
              </div>
              <span className={`font-mono text-mono-xs shrink-0 ${mount.status === 'mounted' ? 'text-success' : 'text-warning'}`}>
                {mount.status === 'mounted' ? (mount.readOnly ? 'mounted · ro' : 'mounted') : 'unavailable'}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const renderPackagesTab = () => {
    const registry = getRegistryStatus();
    const registryDetail = registry.url
      ? `${registry.source === 'remote' ? 'remote' : 'bundled fallback'}: ${registry.url}${
          registry.lastError ? ` (${registry.lastError})` : ''
        }`
      : 'bundled catalog · set VITE_WRYXPKG_REGISTRY_URL for a remote registry';

    return (
    <div className="flex-1 flex flex-col gap-gutter-md overflow-auto">
      {onOpenWryxPkg && (
        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-primary/40 flex items-center justify-between gap-gutter-sm flex-wrap">
          <div className="min-w-0">
            <span className="font-title text-title-sm text-dark-on-surface block">
              WryxPKG — unified application manager
            </span>
            <span className="font-body text-body-xs text-dark-on-surface-variant block">
              Manage WryxOS applications in WryxFS and real Ubuntu APT packages in WSL2 from one window.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenWryxPkg}
            className="px-gutter-sm py-1.5 rounded bg-dark-primary-container text-dark-on-primary-container font-label text-label-sm hover:opacity-90 shrink-0"
          >
            Open WryxPKG
          </button>
        </div>
      )}
      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block shrink-0">
            Install Package
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant text-right break-all">
            WryxPKG ({registryDetail})
          </span>
        </div>
        <div className="flex gap-gutter-xs">
          <input
            type="text"
            value={packageSearch}
            onChange={(e) => handlePackageSearch(e.target.value)}
            placeholder="Search packages (e.g. convex-tools, kernext-shell)..."
            className="flex-1 px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
            disabled={searching}
          />
          {searching && <span className="text-dark-on-surface-variant">Searching...</span>}
        </div>
        {searchResults.length > 0 && (
          <div className="max-h-48 overflow-auto border-t border-dark-outline-variant/40 pt-gutter-xs">
            {searchResults.map((pkg: any) => {
              const installed = packages.find((p) => p.manifest.id === pkg.name);
              return (
                <button
                  key={pkg.name}
                  type="button"
                  onClick={() => handleInstall(pkg.name, pkg.version)}
                  disabled={packageBusy || !!installed}
                  className={`w-full px-2 py-1.5 rounded font-mono text-mono-sm border text-left transition-colors flex flex-col gap-0.5 ${
                    installed
                      ? 'bg-dark-surface-container-low text-dark-on-surface-variant border-dark-outline-variant/20 cursor-not-allowed'
                      : 'bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-xs">{pkg.name}</span>
                    <span className="font-mono text-mono-xs text-dark-on-surface-variant">v{pkg.version}</span>
                  </div>
                  <span className="font-body text-body-xs text-dark-on-surface-variant truncate">{pkg.description}</span>
                  <div className="flex items-center gap-1 text-xs text-dark-on-surface-variant">
                    <span>Size: {formatBytes(pkg.size)}</span>
                    {pkg.dependencies.length > 0 && <span>Deps: {pkg.dependencies.length}</span>}
                    {installed && <span className="text-success">Installed</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <span className="font-title text-title-sm text-dark-on-surface block">
            Installed Packages ({packages.length})
          </span>
          <button
            type="button"
            onClick={refreshPackages}
            disabled={packageBusy}
            className="px-2 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright"
          >
            Refresh
          </button>
        </div>

        {packages.length === 0 ? (
          <div className="py-8 text-center font-body text-body-sm text-dark-on-surface-variant">
            No packages installed. Search the registry to install packages.
          </div>
        ) : (
          <div className="divide-y divide-dark-outline-variant/30">
            {packages.map((pkg) => (
              <div key={pkg.manifest.id} className="p-gutter-sm flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="material-symbols-outlined text-body-md text-dark-secondary">extension</span>
                    <div>
                      <span className="font-title text-title-xs text-dark-on-surface">{pkg.manifest.name}</span>
                      <span className="font-mono text-mono-xs text-dark-on-surface-variant ml-1">v{pkg.manifest.version}</span>
                      {!pkg.enabled && <span className="ml-1 px-1 py-0.5 text-xs rounded bg-warning/20 text-warning">Disabled</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-xs">
                    {!pkg.enabled && (
                      <button
                        type="button"
                        onClick={() => handleEnable(pkg.manifest.id)}
                        disabled={packageBusy}
                        className="px-2 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40"
                      >
                        Enable
                      </button>
                    )}
                    {pkg.enabled && (
                      <button
                        type="button"
                        onClick={() => handleDisable(pkg.manifest.id)}
                        disabled={packageBusy}
                        className="px-2 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-mono text-mono-xs border border-dark-outline-variant/40 hover:bg-dark-surface-bright"
                      >
                        Disable
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleUpdate(pkg.manifest.id)}
                      disabled={packageBusy}
                      className="px-2 py-1 rounded bg-dark-secondary-container text-dark-on-secondary-container font-mono text-mono-xs hover:opacity-90"
                    >
                      Update
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUninstall(pkg.manifest.id)}
                      disabled={packageBusy}
                      className="px-2 py-1 rounded bg-danger/10 border border-danger/30 font-mono text-mono-xs text-danger hover:bg-danger/20"
                    >
                      Uninstall
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-gutter-xs text-xs text-dark-on-surface-variant">
                  <span>Path: <code className="font-mono">{pkg.installPath}</code></span>
                  <span>Files: {pkg.files.length}</span>
                  <span>Size: {formatBytes(pkg.manifest.storageQuota)}</span>
                  <span>Checksum: {pkg.verified ? 'verified (SHA-256)' : 'mismatch'}</span>
                  <span>Signature: {pkg.signatureStatus}</span>
                  <span>Installed: {new Date(pkg.installedAt).toLocaleDateString()}</span>
                  {pkg.manifest.dependencies.length > 0 && (
                    <span>Deps: {pkg.manifest.dependencies.join(', ')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
    );
  };

  const renderNetworkTab = () => (
    <div className="flex-1 flex flex-col gap-gutter-md overflow-auto">
      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <span className="font-title text-title-sm text-dark-on-surface block">
            Network Status
          </span>
          <span className={`font-mono text-mono-xs px-2 py-0.5 rounded ${networkOnline ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'}`}>
            {networkOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm">
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Total Requests</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">{networkStats?.totalRequests ?? 0}</span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Completed</span>
            <span className="font-mono text-mono-sm text-success">{networkStats?.completedRequests ?? 0}</span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Failed</span>
            <span className="font-mono text-mono-sm text-danger">{networkStats?.failedRequests ?? 0}</span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Avg Response</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">{Math.round(networkStats?.averageResponseTime ?? 0)} ms</span>
          </div>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">Active WebSocket Connections</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">{networkStats?.activeConnections ?? 0}</span>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">Requests by Domain</span>
          <div className="flex flex-wrap gap-1 mt-1">
            {Object.entries((networkStats?.requestsByDomain as Record<string, number>) || {}).map(([domain, count]) => (
              <span key={domain} className="px-1.5 py-0.5 text-xs rounded bg-dark-surface-container border border-dark-outline-variant/40 font-mono">
                {domain}: {count}
              </span>
            ))}
          </div>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Network Configuration</span>
          <div className="grid grid-cols-2 gap-gutter-xs text-xs">
            <span className="font-body text-body-xs text-dark-on-surface-variant">Default Timeout</span>
            <span className="font-mono text-mono-xs text-dark-on-surface">{getNetworkConfig().defaultTimeout} ms</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Max Retries</span>
            <span className="font-mono text-mono-xs text-dark-on-surface">{getNetworkConfig().maxRetries}</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Retry Delay</span>
            <span className="font-mono text-mono-xs text-dark-on-surface">{getNetworkConfig().retryDelay} ms</span>
          </div>
        </div>
      </div>
    </div>
  );

  const renderOfflineTab = () => (
    <div className="flex-1 flex flex-col gap-gutter-md overflow-auto">
      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <span className="font-title text-title-sm text-dark-on-surface block">
            Offline Support
          </span>
          <span className={`font-mono text-mono-xs px-2 py-0.5 rounded ${networkOnline ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'}`}>
            {networkOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        {import.meta.env.DEV && (
          <p className="font-body text-body-xs text-dark-on-surface-variant">
            Service Worker caching is disabled while running the Vite dev server. Test offline
            caching with a production build or preview.
          </p>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm">
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Service Worker</span>
            <span className={`font-mono text-mono-sm ${swRegistered ? 'text-success' : 'text-danger'}`}>
              {swRegistered ? 'Registered' : 'Not Registered'}
            </span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Cache Size</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">{formatBytes(cacheSize)}</span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Max Cache</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">{formatBytes(offlineConfig?.maxCacheSize || 0)}</span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Background Sync</span>
            <span className={`font-mono text-mono-sm ${offlineConfig?.backgroundSyncEnabled ? 'text-success' : 'text-danger'}`}>
              {offlineConfig?.backgroundSyncEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
        </div>

        <div className="flex gap-gutter-xs">
          <button
            type="button"
            onClick={handleSwRegister}
            disabled={swRegistered}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright"
          >
            <span className="font-title text-title-xs">Register Service Worker</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Enable offline caching</span>
          </button>
          <button
            type="button"
            onClick={handleSwUnregister}
            disabled={!swRegistered}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright"
          >
            <span className="font-title text-title-xs">Unregister Service Worker</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Disable offline caching</span>
          </button>
          <button
            type="button"
            onClick={handleClearCache}
            disabled={cacheSize === 0}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright"
          >
            <span className="font-title text-title-xs">Clear Cache</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Remove all cached assets</span>
          </button>
          <button
            type="button"
            onClick={handleQueueSync}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40"
          >
            <span className="font-title text-title-xs">Queue Sync Task</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Background sync when online</span>
          </button>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">Pending Sync Tasks</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">{offline.getPendingSyncTasks().length}</span>
          <div className="max-h-32 overflow-auto mt-1 text-xs text-dark-on-surface-variant font-mono">
            {offline.getPendingSyncTasks().map((task: any, i: number) => (
              <div key={i} className="flex gap-2 py-0.5">
                <span>{task.type}</span>
                <span>{JSON.stringify(task.payload).slice(0, 50)}</span>
                <span>Retries: {task.retries}/{task.maxRetries}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Cache Strategies</span>
          <div className="text-xs text-dark-on-surface-variant font-mono">
            {offlineConfig?.strategies?.map((s: any, i: number) => (
              <div key={i} className="flex gap-2 py-0.5">
                <span className="text-dark-on-surface">{s.pattern}</span>
                <span className="text-dark-primary">{s.strategy}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const renderRecoveryTab = () => (
    <div className="flex-1 flex flex-col gap-gutter-md overflow-auto">
      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <span className="font-title text-title-sm text-dark-on-surface block">
            System Recovery
          </span>
          <span className={`font-mono text-mono-xs px-2 py-0.5 rounded ${recoveryInProgress ? 'bg-warning/20 text-warning' : integrityReport && !integrityReport.healthy ? 'bg-danger/20 text-danger' : integrityReport ? 'bg-success/20 text-success' : 'bg-dark-surface-container-high text-dark-on-surface-variant'}`}>
            {recoveryInProgress
              ? 'Recovery in Progress'
              : integrityReport
                ? integrityReport.healthy
                  ? 'System Healthy'
                  : 'Issues Detected'
                : 'Not Checked'}
          </span>
        </div>

        <div className="flex gap-gutter-xs">
          <button
            type="button"
            onClick={handleCreateRecoveryPoint}
            disabled={recoveryInProgress}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40"
          >
            <span className="font-title text-title-xs">Create Recovery Point</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Manual snapshot of current state</span>
          </button>
          <button
            type="button"
            onClick={handleRunIntegrityCheck}
            disabled={recoveryInProgress || integrityRunning}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-secondary-container text-dark-on-secondary-container font-mono text-mono-xs hover:opacity-90"
          >
            <span className="font-title text-title-xs">{integrityRunning ? 'Checking...' : 'Run Integrity Check'}</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Verify system integrity</span>
          </button>
          <button
            type="button"
            onClick={handleAttemptAutoRecovery}
            disabled={recoveryInProgress}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-warning/20 border border-warning/40 font-mono text-mono-xs text-warning hover:bg-warning/30"
          >
            <span className="font-title text-title-xs">Attempt Auto-Recovery</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Automated repair attempt</span>
          </button>
          <button
            type="button"
            onClick={handleExportRecovery}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright"
          >
            <span className="font-title text-title-xs">Export Recovery Data</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Download recovery configuration</span>
          </button>
        </div>

        {integrityReport && (
          <div className="p-gutter-sm bg-dark-surface-container-low rounded border border-dark-outline-variant/40 flex flex-col gap-1">
            <span className="font-mono text-mono-xs text-dark-on-surface-variant">
              Last Check: <span className="text-dark-on-surface">{new Date(integrityReport.timestamp).toLocaleString()}</span>
            </span>
            <span className={`font-mono text-mono-xs ${integrityReport.healthy ? 'text-success' : 'text-danger'}`}>
              Status: {integrityReport.healthy ? 'All Checks Passed' : `${integrityReport.checks.filter((c: any) => !c.passed).length} Checks Failed`}
            </span>
            <span className="font-mono text-mono-xs text-dark-on-surface-variant">
              Duration: {integrityReport.duration} ms
            </span>
            <div className="text-xs text-dark-on-surface-variant font-mono">
              {integrityReport.checks.map((check: any, i: number) => (
                <div key={i} className="flex gap-2 py-0.5">
                  <span className={check.passed ? 'text-success' : check.severity === 'critical' ? 'text-danger' : 'text-warning'}>
                    {check.passed ? '\u2713' : '\u2717'} {check.name}
                  </span>
                  {check.message && <span className="ml-2">{check.message}</span>}
                  <span className="ml-auto text-dark-on-surface-variant">({check.severity})</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Recovery Points ({recoveryPoints.length})</span>
          {recoveryPoints.length === 0 ? (
            <div className="py-4 text-center font-body text-body-sm text-dark-on-surface-variant">
              No recovery points. Create one to enable system restore.
            </div>
          ) : (
            <div className="divide-y divide-dark-outline-variant/30 max-h-64 overflow-auto">
              {recoveryPoints.slice().reverse().map((point) => (
                <div key={point.id} className="p-gutter-sm flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-title text-title-xs text-dark-on-surface">{point.description}</span>
                      <span className="font-mono text-mono-xs text-dark-on-surface-variant ml-1">{new Date(point.timestamp).toLocaleString()}</span>
                      <span className={`ml-1 px-1 py-0.5 text-xs rounded ${point.verified ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                        {point.verified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreRecoveryPoint(point.id)}
                      disabled={recoveryInProgress}
                      className="px-2 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40"
                    >
                      Restore
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Periodic Integrity Checks</span>
          <div className="flex gap-gutter-xs">
            <button
              type="button"
              onClick={handleStartIntegrityChecks}
              className="px-2 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40"
            >
              Start Periodic Checks
            </button>
            <button
              type="button"
              onClick={handleStopIntegrityChecks}
              className="px-2 py-1 rounded bg-danger/10 border border-danger/30 font-mono text-mono-xs text-danger hover:bg-danger/20"
            >
              Stop Periodic Checks
            </button>
          </div>
          <div className="text-xs text-dark-on-surface-variant">
            Interval: {getRecoveryConfig().integrityCheckInterval / 1000 / 60} minutes
          </div>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Export Recovery Data</span>
          <button
            type="button"
            onClick={handleExportRecovery}
            className="px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors flex flex-col gap-0.5 bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright"
          >
            <span className="font-title text-title-xs">Export Recovery Data</span>
            <span className="font-body text-body-xs text-dark-on-surface-variant">Download complete recovery configuration</span>
          </button>
        </div>
      </div>
    </div>
  );

  const renderSecurityTab = () => (
    <div className="flex-1 flex flex-col gap-gutter-md overflow-auto">
      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <span className="font-title text-title-sm text-dark-on-surface block">
            Security Status
          </span>
          <span className="font-mono text-mono-xs px-2 py-0.5 rounded bg-success/20 text-success">
            Policies Active
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm">
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Audit Entries</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">{auditLog.length}</span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Strict Path Validation</span>
            <span className={`font-mono text-mono-sm ${securityConfig?.strictPathValidation ? 'text-success' : 'text-danger'}`}>
              {securityConfig?.strictPathValidation ? 'Enabled' : 'Disabled'}
            </span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Max Path Length</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">{securityConfig?.maxPathLength ?? 4096}</span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-xs text-dark-on-surface-variant block">Audit Logging</span>
            <span className={`font-mono text-mono-sm ${securityConfig?.auditLogEnabled ? 'text-success' : 'text-danger'}`}>
              {securityConfig?.auditLogEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Recent Audit Log</span>
          {auditLog.length === 0 ? (
            <div className="py-4 text-center font-body text-body-sm text-dark-on-surface-variant">
              No audit entries
            </div>
          ) : (
            <div className="max-h-64 overflow-auto divide-y divide-dark-outline-variant/30 text-xs">
              {auditLog.map((entry, i) => (
                <div key={i} className="p-gutter-xs flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className={`px-1.5 py-0.5 text-xs rounded ${entry.result === 'allowed' ? 'bg-success/20 text-success' : entry.result === 'denied' ? 'bg-danger/20 text-danger' : 'bg-warning/20 text-warning'}`}>
                      {entry.result.toUpperCase()}
                    </span>
                    <span className="font-mono text-mono-xs text-dark-on-surface">{entry.action}</span>
                    <span className="font-mono text-mono-xs text-dark-on-surface-variant">{entry.resource}</span>
                    <span className="font-body text-body-xs text-dark-on-surface-variant ml-auto">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                  </div>
                  {entry.details && (
                    <div className="ml-6 text-xs text-dark-on-surface-variant font-mono">
                      {JSON.stringify(entry.details).slice(0, 100)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Security Policies</span>
          <div className="text-xs text-dark-on-surface-variant font-mono">
            {getAllPolicies().map((policy) => (
              <div key={policy.name} className="flex items-center justify-between py-1">
                <span>{policy.name}</span>
                <span className="text-dark-on-surface-variant">Default: {policy.defaultAction} · {policy.rules.length} rules</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">Security Headers</span>
          <div className="text-xs font-mono text-dark-on-surface-variant">
            {Object.entries(getSecurityHeaders()).map(([key, value]) => (
              <div key={key} className="flex gap-2 py-0.5">
                <span className="text-dark-on-surface">{key}</span>
                <span className="truncate flex-1">{value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">CSP Nonce Generator</span>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(generateCspNonce())}
            className="px-2 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40"
          >
            Generate &amp; Copy CSP Nonce
          </button>
        </div>
      </div>
    </div>
  );

  const renderSystemTab = () => (
    <div className="flex flex-col gap-gutter-sm">
      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
      <span className="font-title text-title-sm text-dark-on-surface block">
        System Information
      </span>
      <div className="grid grid-cols-2 gap-gutter-xs">
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">WryxOS Version</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">0.1.0</span>
        </div>
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">KERNEXT Shell</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">0.1.0</span>
        </div>
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">Wryxterm</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">0.1.0</span>
        </div>
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">WryxCode</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">0.1.0</span>
        </div>
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">Rust Toolchain</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">1.100.1</span>
        </div>
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">WASM Target</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">wasm32-unknown-unknown</span>
        </div>
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">Vite</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">7.3.8</span>
        </div>
        <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
          <span className="font-label text-label-sm text-dark-on-surface-variant block">React</span>
          <span className="font-mono text-mono-sm text-dark-on-surface">19</span>
        </div>
      </div>
      </div>

      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface block">
            Linux Integration · WryxBridge
          </span>
          <button
            type="button"
            onClick={() => void refreshWslStatus()}
            disabled={!companionStatus.connected || !companionStatus.paired || Boolean(wslInfo?.loading)}
            className="px-2 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40 disabled:opacity-40"
          >
            {wslInfo?.loading ? 'Probing…' : 'Refresh WSL'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-gutter-xs">
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">Companion</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">
              {companionStatus.connected
                ? companionStatus.paired
                  ? 'Connected · paired'
                  : 'Connected · not paired'
                : 'Not connected'}
            </span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">Protocol</span>
            <span className="font-mono text-mono-sm text-dark-on-surface">
              {companionStatus.protocolVersion ?? '—'}
            </span>
          </div>
        </div>

        {!companionStatus.connected && (
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            WryxBridge is not reachable on 127.0.0.1:9443. Start the Windows companion
            (`pnpm start` in companion/windows) to enable native app launching and WSL
            Linux sessions. Linux commands are not emulated in the browser. WSLg GUI
            applications and host filesystem mounts are not supported.
          </p>
        )}

        {companionStatus.connected && !companionStatus.paired && (
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => void handlePairCompanion()}
              className="px-2 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-xs text-dark-primary hover:bg-dark-primary-container/40"
            >
              Pair with companion
            </button>
            {wslInfo?.error && (
              <span className="font-mono text-mono-xs text-danger">{wslInfo.error}</span>
            )}
          </div>
        )}

        {companionStatus.connected && companionStatus.paired && (
          <div className="flex flex-col gap-gutter-xs">
            {wslInfo?.loading && (
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                Querying WSL distributions on the host…
              </span>
            )}
            {wslInfo && !wslInfo.loading && !wslInfo.available && (
              <span className="font-mono text-mono-xs text-danger">
                WSL unavailable: {wslInfo.error ?? 'not installed on the host'}
              </span>
            )}
            {wslInfo && !wslInfo.loading && wslInfo.available && wslInfo.distros.length === 0 && (
              <span className="font-mono text-mono-xs text-dark-on-surface-variant">
                WSL is installed, but no Linux distributions are installed.
              </span>
            )}
            {wslInfo?.distros.map((distro) => (
              <div
                key={distro.name}
                className="flex items-center justify-between px-2 py-1 rounded bg-dark-surface-container-low border border-dark-outline-variant/40 font-mono text-mono-xs text-dark-on-surface"
              >
                <span>
                  {distro.name}
                  {distro.isDefault ? ' (default)' : ''}
                </span>
                <span className="text-dark-on-surface-variant">
                  WSL{distro.version ?? '?'} · {distro.state}
                </span>
              </div>
            ))}
          </div>
        )}

        {companionStatus.lastError && (
          <span className="font-mono text-mono-xs text-dark-on-surface-variant">
            {companionStatus.lastError}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 p-gutter-md flex flex-col gap-gutter-md overflow-auto">
      <div className="flex flex-wrap gap-gutter-xs border-b border-dark-outline-variant/40 pb-gutter-xs">
        {renderTab('appearance', 'Appearance', 'palette')}
        {renderTab('storage', 'Storage', 'hard_drive')}
        {renderTab('packages', 'Packages', 'extension')}
        {renderTab('network', 'Network', 'wifi')}
        {renderTab('offline', 'Offline', 'cloud_off')}
        {renderTab('recovery', 'Recovery', 'backup')}
        {renderTab('security', 'Security', 'shield')}
        {renderTab('system', 'System', 'settings_system_daydream')}
      </div>

      {activeTab === 'appearance' && renderAppearanceTab()}
      {activeTab === 'storage' && renderStorageTab()}
      {activeTab === 'packages' && renderPackagesTab()}
      {activeTab === 'network' && renderNetworkTab()}
      {activeTab === 'offline' && renderOfflineTab()}
      {activeTab === 'recovery' && renderRecoveryTab()}
      {activeTab === 'security' && renderSecurityTab()}
      {activeTab === 'system' && renderSystemTab()}
    </div>
  );
};