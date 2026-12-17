import React from 'react';
import { TelemetrySnapshot, VmStatus, WindowLayoutMode } from '../types/wryxos';

interface VmControlHeaderProps {
  vmStatus: VmStatus;
  telemetry: TelemetrySnapshot;
  layoutMode: WindowLayoutMode;
  onRestart: () => void;
  onTogglePower: () => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  onSaveAll?: () => void;
  onRefreshStats?: () => void;
  hasUnsavedFiles?: boolean;
}

export const VmControlHeader: React.FC<VmControlHeaderProps> = ({
  vmStatus,
  telemetry,
  layoutMode,
  onRestart,
  onTogglePower,
  onToggleFullscreen,
  isFullscreen,
  onSaveAll,
  onRefreshStats,
  hasUnsavedFiles,
}) => {
  const statusStyles =
    vmStatus === 'running'
      ? {
          badge: 'bg-success/20 text-success border-success/30',
          dot: 'bg-success',
          label: 'Running',
        }
      : vmStatus === 'restarting'
      ? {
          badge: 'bg-warning/20 text-warning border-warning/30',
          dot: 'bg-warning animate-pulse',
          label: 'Restarting',
        }
      : {
          badge: 'bg-danger/20 text-danger border-danger/30',
          dot: 'bg-danger',
          label: 'Stopped',
        };

  return (
    <header className="px-gutter-md pr-4 py-gutter-sm bg-dark-surface-container-low border-b border-dark-outline-variant/50 flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
      <div className="flex items-center gap-gutter-md flex-wrap">
        <div className="flex items-center gap-gutter-sm">
          <span className="font-title text-title-sm text-dark-on-surface whitespace-nowrap">
            WryxOS
          </span>
          <span className="font-mono text-mono-sm text-dark-on-surface-variant whitespace-nowrap">
            KERNEXT WASM
          </span>
        </div>

        <span
          role="status"
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border shrink-0 ${statusStyles.badge}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusStyles.dot}`} />
          <span className="font-label text-label-sm whitespace-nowrap">{statusStyles.label}</span>
        </span>

        {layoutMode === 'focused-editor' ? (
          <div className="hidden md:flex items-center gap-gutter-md font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
            <span>/home/wryx/projects/wryxhub</span>
            <span aria-hidden="true">·</span>
            <span>WryxFS Sync</span>
          </div>
        ) : layoutMode === 'focused-terminal' ? (
          <div className="hidden md:flex items-center gap-gutter-md font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
            <span>{typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? '?' : '?'} logical CPUs</span>
            <span aria-hidden="true">·</span>
            <span>
              {telemetry.ramUsedGb.toFixed(1)} / {telemetry.ramTotalGb.toFixed(1)} GB RAM
            </span>
            <span aria-hidden="true">·</span>
            <span>WryxFS + KERNEXT</span>
          </div>
        ) : layoutMode === 'focused-monitor' ? (
          <div className="hidden md:flex items-center gap-gutter-md font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
            <span>Observable telemetry</span>
            <span aria-hidden="true">·</span>
            <span>Telemetry Poll 2s</span>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-gutter-md font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
            <span>{typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? '?' : '?'} logical CPUs</span>
            <span aria-hidden="true">·</span>
            <span>
              {telemetry.ramUsedGb.toFixed(1)} / {telemetry.ramTotalGb.toFixed(1)} GB RAM
            </span>
            <span aria-hidden="true">·</span>
            <span>Net RTT {telemetry.latencyMs}ms</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-gutter-sm shrink-0 pr-1">
        {layoutMode === 'focused-editor' && onSaveAll && (
          <button
            type="button"
            onClick={onSaveAll}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-bright transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              save
            </span>
            <span className="font-label text-label-lg">
              {hasUnsavedFiles ? 'Save All*' : 'Save All'}
            </span>
          </button>
        )}

        {layoutMode === 'focused-monitor' && onRefreshStats && (
          <button
            type="button"
            onClick={onRefreshStats}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-bright transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              refresh
            </span>
            <span className="font-label text-label-lg">Refresh Stats</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRestart}
          disabled={vmStatus === 'restarting'}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-bright disabled:opacity-50 transition-colors duration-state-change whitespace-nowrap shrink-0"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            restart_alt
          </span>
          <span className="font-label text-label-lg">Restart</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-bright transition-colors duration-state-change whitespace-nowrap shrink-0"
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
          </span>
          <span className="font-label text-label-lg">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
        </button>
        <button
          type="button"
          onClick={onTogglePower}
          disabled={vmStatus === 'restarting'}
          title="Quit WryxOS"
          className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded transition-colors duration-state-change whitespace-nowrap shrink-0 ${
            vmStatus === 'stopped'
              ? 'bg-success/20 text-success border border-success/40 hover:bg-success hover:text-on-success'
              : 'bg-dark-error-container text-dark-on-error-container hover:bg-danger hover:text-on-danger'
          }`}
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            power_settings_new
          </span>
          <span className="font-label text-label-lg">
            {vmStatus === 'stopped' ? 'Start WryxOS' : 'Power Off'}
          </span>
        </button>

      </div>
    </header>
  );
};







