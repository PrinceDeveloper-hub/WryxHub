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
  const [ttlSeconds, setTtlSeconds] = useState(14 * 60 + 42);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTtlSeconds((s) => (s > 1 ? s - 1 : 15 * 60));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const mins = String(Math.floor(ttlSeconds / 60)).padStart(2, '0');
  const secs = String(ttlSeconds % 60).padStart(2, '0');

  const handleClipboardSync = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText('wryx@wryxos-vm:~/projects/wryxhub').catch(() => {});
    }
    onNotice('Clipboard synced with Ubuntu VM (:0)');
  };

  const handleCtrlAltDel = () => {
    onNotice('Sent Ctrl+Alt+Del RFB key event to Xorg display :0');
  };

  return (
    <aside
      aria-label="noVNC Stream Controls"
      className="absolute top-4 right-4 z-30 w-80 sm:w-96 rounded-lg bg-dark-surface-container-low/90 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl p-gutter-md flex flex-col gap-gutter-sm"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-body-md text-dark-primary" aria-hidden="true">
            cast_connected
          </span>
          <span className="font-title text-title-sm text-dark-on-surface">noVNC Session</span>
        </div>
        <span className="font-mono text-mono-sm text-success tabular-nums">
          {streamStatus === 'noVNC Live' ? 'RFB 3.8 · TightPNG' : streamStatus}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-gutter-xs p-gutter-sm rounded bg-dark-surface-container-lowest/70 border border-dark-outline-variant/40 font-mono text-mono-sm tabular-nums">
        <div>
          <span className="text-dark-on-surface-variant block">Latency</span>
          <span className="text-dark-on-surface">{telemetry.latencyMs} ms</span>
        </div>
        <div>
          <span className="text-dark-on-surface-variant block">Stream</span>
          <span className="text-dark-on-surface">60 FPS</span>
        </div>
        <div>
          <span className="text-dark-on-surface-variant block">Token TTL</span>
          <span className="text-dark-primary">
            {mins}:{secs}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-gutter-sm">
        <button
          type="button"
          onClick={handleClipboardSync}
          className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant/60 hover:bg-dark-surface-bright font-label text-label-sm transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            content_paste
          </span>
          <span className="truncate">Clipboard</span>
        </button>

        <button
          type="button"
          onClick={handleCtrlAltDel}
          className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant/60 hover:bg-dark-surface-bright font-label text-label-sm transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
            keyboard
          </span>
          <span className="truncate">Ctrl+Alt+Del</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTtlSeconds(15 * 60);
            onReconnect();
          }}
          className="shrink-0 inline-flex items-center justify-center px-3 py-1.5 rounded bg-dark-primary-container text-dark-on-primary-container hover:bg-dark-primary hover:text-dark-on-primary font-label text-label-sm transition-colors duration-state-change"
        >
          <span>Reconnect</span>
        </button>
      </div>
    </aside>
  );
};
