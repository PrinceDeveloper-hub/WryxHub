import { ProcessItem } from '../../types/os';

interface WryxOSMonitorAppProps {
  cpuHistory: number[];
  processes: ProcessItem[];
  onKillProcess: (pid: number) => void;
  onRestoreProcesses: () => void;
}

export function WryxOSMonitorApp({
  cpuHistory,
  processes,
  onKillProcess,
  onRestoreProcesses,
}: WryxOSMonitorAppProps) {
  const cpuNow = cpuHistory[cpuHistory.length - 1] ?? 19;
  const points = cpuHistory.map((v, i) => `${i * 30},${70 - v}`).join(' ');

  return (
    <div className="flex-1 p-gutter-lg overflow-y-auto wryxos-scroll space-y-gutter-lg">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
        <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
          <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            CPU Load
          </div>
          <div className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
            {cpuNow}%
          </div>
        </div>
        <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
          <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Memory
          </div>
          <div className="font-headline text-headline-md text-light-secondary dark:text-dark-secondary tabular-nums">
            11.4 GB
          </div>
        </div>
        <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
          <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Network
          </div>
          <div className="font-headline text-headline-md text-cyan-glow tabular-nums">42 Mbps</div>
        </div>
        <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
          <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Battery Health
          </div>
          <div className="font-headline text-headline-md text-cyber-neon tabular-nums">98%</div>
        </div>
      </div>

      <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50">
        <div className="flex items-center justify-between mb-gutter-sm">
          <span className="font-headline text-title-md">CPU Telemetry History</span>
          <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            12 Cores • 3.8 GHz
          </span>
        </div>
        <svg viewBox="0 0 450 75" className="w-full h-24">
          <polyline fill="none" stroke="#06B6D4" strokeWidth="2.5" points={points} />
        </svg>
      </div>

      <div>
        <div className="flex items-center justify-between mb-gutter-sm">
          <span className="font-headline text-title-md">Active Processes</span>
          {processes.length < 5 && (
            <button
              type="button"
              onClick={onRestoreProcesses}
              className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
            >
              Restore Daemons
            </button>
          )}
        </div>
        <div className="rounded-lg border border-light-outline-variant/50 dark:border-dark-outline-variant/50 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead className="bg-light-surface-container dark:bg-dark-surface-container font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <tr>
                <th className="p-gutter-sm">PID</th>
                <th className="p-gutter-sm">Process</th>
                <th className="p-gutter-sm">CPU</th>
                <th className="p-gutter-sm">Memory</th>
                <th className="p-gutter-sm">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant/40 dark:divide-dark-outline-variant/40 font-mono text-mono-sm tabular-nums">
              {processes.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    No user processes active.
                  </td>
                </tr>
              ) : (
                processes.map((p) => (
                  <tr
                    key={p.pid}
                    className="hover:bg-light-surface-container-low/60 dark:hover:bg-dark-surface-container/50"
                  >
                    <td className="p-gutter-sm">{p.pid}</td>
                    <td className="p-gutter-sm font-body text-body-md">{p.name}</td>
                    <td className="p-gutter-sm">{p.cpu}</td>
                    <td className="p-gutter-sm">{p.mem}</td>
                    <td className="p-gutter-sm">
                      <button
                        type="button"
                        onClick={() => onKillProcess(p.pid)}
                        aria-label={`End process ${p.name}`}
                        className="text-light-error dark:text-dark-error hover:underline"
                      >
                        End
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
