import React, { useEffect, useState } from 'react';
import { TelemetrySnapshot } from '../types/wryxos';

interface FullscreenNoVncHudProps {
  telemetry: TelemetrySnapshot;
  streamStatus: string;
  onReconnect: () => void;
  onNotice: (message: string) => void;
}

export const FullscreenNoVncHud: React.FC<FullscreenNoVncHudProps> = ({
  telemetry,
  streamStatus,
  onReconnect,
  onNotice,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(elapsedSeconds % 60).padStart(2, '0');

  const handleCopyUser = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText('wryx@wryxos');
        onNotice('Copied "wryx@wryxos" to the host clipboard');
      } else {
        onNotice('Clipboard API is unavailable in this browser');
      }
    } catch {
      onNotice('Clipboard access was denied by the browser');
    }
  };

  const handleCopyTelemetry = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(JSON.stringify(telemetry));
        onNotice('Copied observable telemetry snapshot');
      } else {
        onNotice('Clipboard API is unavailable in this browser');
      }
    } catch {
      onNotice('Clipboard access was denied by the browser');
    }
  };

  return (
    <aside
      aria-label="WryxOS Session Controls"
      className="absolute top-4 right-4 z-30 w-80 sm:w-96 rounded-lg bg-dark-surface-container-low/90 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl p-gutter-md flex flex-col gap-gutter-sm"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-body-md text-dark-primary" aria-hidden="true">
            desktop_windows
          </span>
          <span className="font-title text-title-sm text-dark-on-surface">WryxOS Session</span>
        </div>
        <span className="font-mono text-mono-sm text-success tabular-nums">
          {streamStatus}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-gutter-xs p-gutter-sm rounded bg-dark-surface-container-lowest/70 border border-dark-outline-variant/40 font-mono text-mono-sm tabular-nums">
        <div>
          <span className="text-dark-on-surface-variant block">Net RTT</span>
          <span className="text-dark-on-surface">{telemetry.latencyMs} ms</span>
        </div>
        <div>
          <span className="text-dark-on-surface-variant block">Uptime</span>
          <span className="text-dark-on-surface">
            {mins}:{secs}
          </span>
        </div>
        <div>
          <span className="text-dark-on-surface-variant block">Host CPU</span>
          <span className="text-dark-primary">N/A</span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-gutter-sm">
        <button
          type="button"
          onClick={() => void handleCopyUser()}
          className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant/60 hover:bg-dark-surface-bright font-label text-label-sm transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            content_paste
          </span>
          <span className="truncate">Copy User</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyTelemetry()}
          className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant/60 hover:bg-dark-surface-bright font-label text-label-sm transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            monitor_heart
          </span>
          <span className="truncate">Telemetry</span>
        </button>

        <button
          type="button"
          onClick={onReconnect}
          className="shrink-0 inline-flex items-center justify-center px-3 py-1.5 rounded bg-dark-primary-container text-dark-on-primary-container hover:bg-dark-primary hover:text-dark-on-primary font-label text-label-sm transition-colors duration-state-change"
        >
          <span>Refresh</span>
        </button>
      </div>
    </aside>
  );
};
