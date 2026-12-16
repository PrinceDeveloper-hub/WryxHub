import React, { useState } from 'react';
import { ProcessItem, TelemetrySnapshot } from '../../types/wryxos';

interface SystemMonitorAppProps {
  variant: 'windowed' | 'focused';
  telemetry: TelemetrySnapshot;
  processes: ProcessItem[];
  onKillProcess: (pid: number) => void;
  onFocusMode?: () => void;
  onMinimize?: () => void;
  onMaximize?: () => void;
  onClose?: () => void;
}

export const SystemMonitorApp: React.FC<SystemMonitorAppProps> = ({
  variant,
  telemetry,
  processes,
  onKillProcess,
  onFocusMode,
  onMinimize,
  onMaximize,
  onClose,
}) => {
  const [filterText, setFilterText] = useState('');

  const ramPct = Math.round((telemetry.ramUsedGb / telemetry.ramTotalGb) * 1000) / 10;
  const diskPct = Math.round((telemetry.diskUsedGb / telemetry.diskTotalGb) * 1000) / 10;

  const filteredProcesses = processes.filter(
    (p) =>
      p.name.toLowerCase().includes(filterText.toLowerCase()) ||
      String(p.pid).includes(filterText)
  );

  if (variant === 'windowed') {
    return (
      <div className="flex-1 p-gutter-md flex flex-col gap-gutter-md overflow-auto">
        <div className="grid grid-cols-3 gap-gutter-sm">
          <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">
              CPU Load
            </span>
            <span className="font-headline text-headline-md text-dark-primary tabular-nums">
              {Math.round(telemetry.cpuTotal)}%
            </span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">
              Memory
            </span>
            <span className="font-headline text-headline-md text-dark-secondary tabular-nums">
              {telemetry.ramUsedGb.toFixed(1)} GB
            </span>
          </div>
          <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block">
              NVMe Disk
            </span>
            <span className="font-headline text-headline-md text-dark-on-surface tabular-nums">
              {telemetry.diskUsedGb.toFixed(1)} GB
            </span>
          </div>
        </div>

        <div className="font-mono text-mono-sm text-dark-on-surface-variant flex flex-col gap-1.5">
          {processes.slice(0, 4).map((p) => (
            <div key={p.pid} className="flex justify-between items-center">
              <span className="truncate">
                PID {p.pid} · {p.name}
              </span>
              <span className="tabular-nums shrink-0">{p.cpu.toFixed(1)}% CPU</span>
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

  // Focused System Monitor matching WryxOS___System_Monitor.html
  return (
    <div className="relative z-20 flex-1 p-gutter-lg flex items-center justify-center min-h-0 overflow-auto">
      <article className="w-full max-w-4xl rounded-lg bg-dark-surface-container-low/95 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex flex-col overflow-hidden">
        <header className="px-gutter-md py-gutter-sm bg-dark-surface-container-high/90 border-b border-dark-outline-variant/40 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-body-md text-dark-tertiary" aria-hidden="true">
              monitoring
            </span>
            <span className="font-title text-title-sm text-dark-on-surface">
              WryxOS System Monitor — Live VM Telemetry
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
                  4 vCPU
                </span>
              </div>
              <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                {telemetry.cpuTotal.toFixed(1)}%
              </span>
              <div className="w-full h-2 rounded-full bg-dark-surface-container-lowest overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, telemetry.cpuTotal)}%` }}
                  className="h-full rounded-full bg-dark-primary-container transition-all duration-300"
                />
              </div>
              <div className="grid grid-cols-4 gap-1 font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                {telemetry.cores.map((c, idx) => (
                  <span key={idx}>
                    C{idx} {Math.round(c)}%
                  </span>
                ))}
              </div>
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
                {telemetry.ramUsedGb.toFixed(1)} / {telemetry.ramTotalGb.toFixed(1)} GB
              </span>
              <div className="w-full h-2 rounded-full bg-dark-surface-container-lowest overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, ramPct)}%` }}
                  className="h-full rounded-full bg-dark-secondary-container transition-all duration-300"
                />
              </div>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                Swap: {telemetry.swapUsedGb.toFixed(1)} / {telemetry.swapTotalGb.toFixed(1)} GB
              </span>
            </div>

            {/* Storage */}
            <div className="p-gutter-md rounded-md bg-dark-surface-container border border-dark-outline-variant/50 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-dark-on-surface-variant uppercase">
                  NVMe Storage
                </span>
                <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
                  {diskPct.toFixed(1)}%
                </span>
              </div>
              <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                {telemetry.diskUsedGb.toFixed(1)} / {telemetry.diskTotalGb} GB
              </span>
              <div className="w-full h-2 rounded-full bg-dark-surface-container-lowest overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, diskPct)}%` }}
                  className="h-full rounded-full bg-dark-tertiary-container transition-all duration-300"
                />
              </div>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                /dev/vda1 · ext4
              </span>
            </div>
          </div>

          {/* Running Processes Table */}
          <div className="rounded-md bg-dark-surface-container-lowest/80 border border-dark-outline-variant/50 overflow-hidden">
            <div className="px-gutter-md py-gutter-sm bg-dark-surface-container border-b border-dark-outline-variant/40 flex flex-wrap items-center justify-between gap-gutter-sm">
              <span className="font-title text-title-sm text-dark-on-surface">
                Active Linux Processes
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
                  eth0: {telemetry.rxMbps.toFixed(1)} Mbps rx · {telemetry.txMbps.toFixed(1)} Mbps tx
                </span>
              </div>
            </div>

            <table className="w-full text-left border-collapse font-mono text-mono-sm tabular-nums">
              <thead>
                <tr className="border-b border-dark-outline-variant/40 text-dark-on-surface-variant">
                  <th className="px-gutter-md py-gutter-xs">PID</th>
                  <th className="px-gutter-md py-gutter-xs">Process</th>
                  <th className="px-gutter-md py-gutter-xs">User</th>
                  <th className="px-gutter-md py-gutter-xs">CPU</th>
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
                      {proc.cpu.toFixed(1)}%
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
                          onClick={() => onKillProcess(proc.pid)}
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
