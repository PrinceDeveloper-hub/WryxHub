import React from 'react';
import { WidgetState } from '../types/os';

interface DesktopWidgetsProps {
  widgets: WidgetState[];
  clockWithSeconds: string;
  firewallActive: boolean;
  cpuLoad: number;
  notesText: string;
  onChangeNotes: (text: string) => void;
  onHideWidget: (id: string) => void;
  onMoveWidget: (id: string, x: number, y: number) => void;
}

export function DesktopWidgets({
  widgets,
  clockWithSeconds,
  firewallActive,
  cpuLoad,
  notesText,
  onChangeNotes,
  onHideWidget,
  onMoveWidget,
}: DesktopWidgetsProps) {
  const startDrag = (w: WidgetState, e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, textarea')) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = w.x;
    const oy = w.y;

    const onMove = (ev: MouseEvent) => {
      onMoveWidget(
        w.id,
        Math.max(8, ox + (ev.clientX - sx)),
        Math.max(8, oy + (ev.clientY - sy))
      );
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div id="widgets-layer" className="hidden lg:block absolute inset-0 z-10 pointer-events-none">
      {widgets
        .filter((w) => w.visible)
        .map((w) => (
          <div
            key={w.id}
            style={{ left: `${w.x}px`, top: `${w.y}px` }}
            className="pointer-events-auto absolute w-64 p-gutter-md rounded-xl wryxos-glass bg-light-surface-container-lowest/75 dark:bg-dark-surface-container-low/85 border border-light-outline-variant/60 dark:border-dark-outline-variant/70 shadow-lg"
          >
            <div
              onMouseDown={(e) => startDrag(w, e)}
              className="flex items-center justify-between mb-1 cursor-grab active:cursor-grabbing"
            >
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {w.title}
              </span>
              <button
                type="button"
                onClick={() => onHideWidget(w.id)}
                className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
                aria-label={`Hide ${w.title}`}
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            </div>

            {w.type === 'clock' && (
              <>
                <div className="font-display text-headline-lg tabular-nums">
                  {clockWithSeconds}
                </div>
                <div className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  San Francisco • 64°F Clear
                </div>
              </>
            )}

            {w.type === 'cyber' && (
              <>
                <div className="flex items-center justify-between">
                  <span
                    className={`font-headline text-title-md ${
                      firewallActive
                        ? 'text-light-tertiary dark:text-cyber-neon'
                        : 'text-light-error dark:text-dark-error'
                    }`}
                  >
                    {firewallActive ? 'Shield Active' : 'Shield Paused'}
                  </span>
                  <span className="font-mono text-mono-sm text-light-tertiary dark:text-cyber-neon tabular-nums">
                    {firewallActive ? '98/100' : '74/100'}
                  </span>
                </div>
                <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  0 Threats • WireGuard Up
                </div>
              </>
            )}

            {w.type === 'perf' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-headline text-title-md text-cyan-glow">CPU Load</span>
                  <span className="font-mono text-mono-sm tabular-nums">{cpuLoad}%</span>
                </div>
                <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  RAM 11.4 / 32 GB • Net 42 Mbps
                </div>
              </>
            )}

            {w.type === 'notes' && (
              <>
                <div className="font-headline text-title-md mb-1">Quick Notes</div>
                <textarea
                  rows={3}
                  value={notesText}
                  onChange={(e) => onChangeNotes(e.target.value)}
                  aria-label="Quick Notes"
                  className="w-full bg-transparent border-none p-0 focus:ring-0 focus:outline-none font-body text-body-md resize-none text-light-on-surface dark:text-dark-on-surface"
                />
              </>
            )}
          </div>
        ))}
    </div>
  );
}
