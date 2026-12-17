import React, { useEffect, useState } from 'react';
import { processManager, resourceMonitor, SystemMetrics, ResourceAlert } from '../../system';

interface SystemMonitorAppProps {
  variant: 'windowed' | 'focused';
  onKillProcess?: (pid: number) => void;
  onFocusMode?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  onClose?: () => void;
}

function formatBytes(bytes: number | undefined): string {
  if (!bytes || bytes < 1024) return `${bytes ?? 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export const SystemMonitorApp: React.FC<SystemMonitorAppProps> = ({
  variant,
  onKillProcess,
  onFocusMode,
  onMinimize,
  onMaximize,
  onClose,
}) => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [alerts, setAlerts] = useState<ResourceAlert[]>([]);
  const [filterText, setFilterText] = useState('');

  useEffect(() => {
    const unsubMetrics = resourceMonitor.subscribeMetrics(setMetrics);
    const unsubAlerts = resourceMonitor.subscribeAlerts((alert: ResourceAlert) => {
      setAlerts((prev) => [...prev.slice(-9), alert]);
    });

    resourceMonitor.startMonitoring(2000);

    return () => {
      unsubMetrics();
      unsubAlerts();
      resourceMonitor.stopMonitoring();
    };
  }, []);

  const ramPct = metrics ? (metrics.memory.virtualUsed / metrics.memory.virtualLimit) * 100 : 0;
  const diskPct = metrics?.storage?.quota && metrics.storage.usage
    ? (metrics.storage.usage / metrics.storage.quota) * 100
    : 0;

  const processes = metrics?.processes
    ? metrics.processes
    : { total: 0, running: 0, sleeping: 0, stopped: 0, zombie: 0, totalCpuTimeMs: 0, totalMemoryBytes: 0 };

  const processList = metrics
    ? processManager.getAllProcesses().map((proc) => ({
        pid: proc.pid,
        name: proc.name,
        command: proc.command,
        user: 'wryx',
        cpuTimeMs: proc.cpuTimeMs,
        memoryMb: Math.round(proc.memoryBytes / (1024 * 1024)),
        state: proc.state === 'running' ? 'Running' : 'Sleeping',
        protected: proc.type === 'system',
      }))
    : [];

  const filteredProcesses = processList.filter(
    (p) =>
      p.name.toLowerCase().includes(filterText.toLowerCase()) ||
      String(p.pid).includes(filterText)
  );

  const handleKill = (pid: number) => {
    void processManager.terminateProcess(pid).catch(() => {
      // Process may already have exited.
    });
    onKillProcess?.(pid);
  };

  if (variant === 'windowed') {
    return (
      <div className="flex-1 p-gutter-md flex flex-col gap-gutter-md overflow-auto">
        <div className="grid grid-cols-3 gap-gutter-sm">
          <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">
              CPU Load
            </span>
            <span className="font-headline text-headline-md text-dark-primary tabular-nums">
              N/A
            </span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">
              Memory
            </span>
            <span className="font-headline text-headline-md text-dark-secondary tabular-nums">
              {metrics ? formatBytes(metrics.memory.virtualUsed) : 'N/A'}
            </span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">
              Storage
            </span>
            <span className="font-headline text-headline-md text-dark-on-surface tabular-nums">
              {metrics?.storage ? formatBytes(metrics.storage.usage) : 'N/A'}
            </span>
          </div>
        </div>

        <div className="font-mono text-mono-sm text-dark-on-surface-variant flex flex-col gap-1.5">
          {processList.slice(0, 4).map((p) => (
            <div key={p.pid} className="flex justify-between items-center">
              <span className="truncate">
                PID {p.pid} · {p.name}
              </span>
              <span className="tabular-nums shrink-0">{p.cpuTimeMs.toFixed(0)} ms CPU time</span>
            </div>
          ))}
        </div>

        {onFocusMode && (
          <div className="mt-auto pt-gutter-sm border-t border-dark-outline-variant/30 flex justify-end">
            <button
              type="button"
              onClick={onFocusMode}
              className="font-label text-label-sm text-dark-primary hover:underline"
            >
              Open Full Telemetry View →
            </button>
          </div>
        )}
      </div>
    );
  }

  // Focused System Monitor
  return (
    <div className="relative z-20 flex-1 p-gutter-lg flex items-center justify-center min-h-0 overflow-auto">
      <article className="w-full max-w-4xl rounded-lg bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex flex-col overflow-hidden">
        <header className="px-gutter-md py-gutter-sm bg-dark-surface-container-high/90 border-b border-dark-outline-variant/40 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-body-md text-dark-tertiary" aria-hidden="true">
              monitoring
            </span>
            <span className="font-title text-title-sm text-dark-on-surface">
              WryxOS System Monitor — Live Runtime Telemetry
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onMinimize}
              aria-label="Minimize System Monitor"
              className="w-3 h-3 rounded-full bg-warning hover:opacity-80"
            />
            <button
              type="button"
              onClick={onMaximize}
              aria-label="Exit Focused System Monitor"
              className="w-3 h-3 rounded-full bg-success hover:opacity-80"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close System Monitor"
              className="w-3 h-3 rounded-full bg-danger hover:opacity-80"
            />
          </div>
        </header>

        {/* Alerts Banner */}
        {alerts.length > 0 && (
          <div className="px-gutter-md py-gutter-sm bg-danger/10 border-b border-danger/30">
            <div className="flex flex-wrap gap-gutter-sm">
              {alerts.slice(-3).map((alert: ResourceAlert, idx: number) => (
                <span key={idx} className="px-2 py-1 text-xs rounded bg-danger/20 text-danger font-mono">
                  {alert.type.toUpperCase()}: {alert.message}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="p-gutter-lg flex flex-col gap-gutter-lg">
          {/* Top 3 Live Resource Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            {/* CPU */}
            <div className="p-gutter-md rounded-md bg-dark-surface-container border border-dark-outline-variant/50 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  CPU Utilization
                </span>
                <span className="font-mono text-mono-sm text-dark-primary tabular-nums">
                  {typeof navigator !== 'undefined' && navigator.hardwareConcurrency
                    ? `${navigator.hardwareConcurrency} logical cores`
                    : 'cores unknown'}
                </span>
              </div>
              <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                N/A
              </span>
              <div className="w-full h-2 rounded-full bg-dark-surface-container-lowest overflow-hidden">
                <div
                  style={{ width: '0%' }}
                  className="h-full rounded-full bg-dark-primary-container transition-all duration-300"
                />
              </div>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                Host CPU usage is not exposed by browsers; per-process CPU time is tracked below.
              </span>
            </div>

            {/* RAM */}
            <div className="p-gutter-md rounded-md bg-dark-surface-container border border-dark-outline-variant/50 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Memory (RAM)
                </span>
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  {ramPct.toFixed(1)}%
                </span>
              </div>
              <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                {metrics ? formatBytes(metrics.memory.virtualUsed) : 'N/A'} / {formatBytes(metrics?.memory.virtualLimit ?? 0)}
              </span>
              <div className="w-full h-2 rounded-full bg-dark-surface-container-lowest overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, ramPct)}%` }}
                  className="h-full rounded-full bg-dark-secondary-container transition-all duration-300"
                />
              </div>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                WASM: {metrics ? formatBytes(metrics.memory.wasmBytes) : 'N/A'}
              </span>
            </div>

            {/* Storage */}
            <div className="p-gutter-md rounded-md bg-dark-surface-container border border-dark-outline-variant/50 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  Browser Storage
                </span>
                <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
                  {diskPct.toFixed(1)}%
                </span>
              </div>
              <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                {metrics?.storage ? formatBytes(metrics.storage.usage) : 'N/A'} / {formatBytes(metrics?.storage?.quota ?? 0)}
              </span>
              <div className="w-full h-2 rounded-full bg-dark-surface-container-lowest overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, diskPct)}%` }}
                  className="h-full rounded-full bg-dark-tertiary-container transition-all duration-300"
                />
              </div>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                Backend: {metrics?.storage?.backend ?? 'unknown'}
              </span>
            </div>
          </div>

          {/* Running Processes Table */}
          <div className="rounded-md bg-dark-surface-container-lowest/80 border border-dark-outline-variant/50 overflow-hidden">
            <div className="px-gutter-md py-gutter-sm bg-dark-surface-container border-b border-dark-outline-variant/40 flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-title text-title-sm text-dark-on-surface">
                Active WryxOS Processes ({processes.total})
              </span>
              <div className="flex items-center gap-gutter-md">
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter PID or process..."
                  className="px-2 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/50 font-mono text-mono-sm text-dark-on-surface outline-none"
                />
                <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                  Network: {metrics?.network.rxBytes ? formatBytes(metrics.network.rxBytes) : 'N/A'} rx · {metrics?.network.txBytes ? formatBytes(metrics.network.txBytes) : 'N/A'} tx
                </span>
              </div>
            </div>

            <table className="w-full text-left border-collapse font-mono text-mono-sm tabular-nums">
              <thead>
                <tr className="border-b border-dark-outline-variant/40 text-dark-on-surface-variant">
                  <th className="px-gutter-md py-gutter-xs">PID</th>
                  <th className="px-gutter-md py-gutter-xs">Process</th>
                  <th className="px-gutter-md py-gutter-xs">User</th>
                  <th className="px-gutter-md py-gutter-xs">CPU time</th>
                  <th className="px-gutter-md py-gutter-xs">Memory</th>
                  <th className="px-gutter-md py-gutter-xs">State</th>
                  <th className="px-gutter-md py-gutter-xs text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-outline-variant/30 text-dark-on-surface">
                {filteredProcesses.map((proc) => (
                  <tr key={proc.pid} className="hover:bg-dark-surface-container/60">
                    <td className="px-gutter-md py-gutter-xs">{proc.pid}</td>
                    <td className="px-gutter-md py-gutter-xs">{proc.name}</td>
                    <td className="px-gutter-md py-gutter-xs">{proc.user}</td>
                    <td className="px-gutter-md py-gutter-xs text-dark-primary">
                      {proc.cpuTimeMs.toFixed(0)} ms
                    </td>
                    <td className="px-gutter-md py-gutter-xs">{proc.memoryMb} MB</td>
                    <td
                      className={`px-gutter-md py-gutter-xs ${
                        proc.state === 'Running' ? 'text-success' : 'text-dark-on-surface-variant'
                      }`}
                    >
                      {proc.state}
                    </td>
                    <td className="px-gutter-md py-gutter-xs text-right">
                      {proc.protected ? (
                        <span className="text-dark-on-surface-variant">System</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleKill(proc.pid)}
                          className="text-danger hover:underline"
                        >
                          End
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </article>
    </div>
  );
};