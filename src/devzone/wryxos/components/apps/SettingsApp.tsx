import React, { useEffect, useState } from 'react';
import { WindowLayoutMode } from '../../types/wryxos';
import { getStatus, setBackend, isLocalFolderSupported } from '../../storage';

interface SettingsAppProps {
  scrimLevel: 'subtle' | 'deep';
  onToggleScrim: () => void;
  layoutMode: WindowLayoutMode;
  onSelectLayout: (mode: WindowLayoutMode) => void;
}

export const SettingsApp: React.FC<SettingsAppProps> = ({
  scrimLevel,
  onToggleScrim,
  layoutMode,
  onSelectLayout,
}) => {
  const [storageStatus, setStorageStatus] = useState<{
    backend: string;
    available: boolean;
    quota?: number;
    usage?: number;
    permissionState?: string;
    localFolderSupported: boolean;
  } | null>(null);
  const [storageBusy, setStorageBusy] = useState(false);

  useEffect(() => {
    refreshStorageStatus();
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
    } catch {
      setStorageStatus(null);
    }
  };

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

  const formatBytes = (bytes?: number) => {
    if (!bytes) return 'Unknown';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };

  const currentBackend = storageStatus?.backend || 'unknown';

  return (
    <div className="flex-1 p-gutter-md flex flex-col gap-gutter-md overflow-auto">
      <div className="flex items-center justify-between p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
        <div>
          <span className="font-title text-title-sm text-dark-on-surface block">
            Desktop Appearance
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Dark Glassmorphism Â· Violet/Cobalt ({scrimLevel === 'subtle' ? 'Standard Scrim' : 'Deep Scrim'})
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
            VM Isolation Mode
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Per-user KVM namespace &amp; encrypted volume
          </span>
        </div>
        <span className="font-mono text-mono-sm text-success">Enforced</span>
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
          Launch Fullscreen noVNC Stream
        </button>
      </div>

      {/* Storage Configuration */}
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
            { id: 'indexeddb', label: 'IndexedDB', desc: 'Browser database (metadata only)', available: true },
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
                Quota: {formatBytes(storageStatus.quota)} Â· Used: {formatBytes(storageStatus.usage)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

