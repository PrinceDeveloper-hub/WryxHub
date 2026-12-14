import React from 'react';
import { APPS } from '../data/initialData';
import { IconColorConfig, WindowState } from '../types/os';
import { resolveIconColor } from '../utils/osLogic';

interface WindowFrameProps {
  win: WindowState;
  iconColors: IconColorConfig;
  isFocused: boolean;
  onFocus: (winId: string) => void;
  onClose: (winId: string) => void;
  onMinimize: (winId: string) => void;
  onMaximize: (winId: string) => void;
  onSnap: (winId: string, side: 'left' | 'right') => void;
  onUpdateGeometry: (winId: string, patch: Partial<Pick<WindowState, 'x' | 'y' | 'w' | 'h'>>) => void;
  children: React.ReactNode;
}

export function WindowFrame({
  win,
  iconColors,
  isFocused,
  onFocus,
  onClose,
  onMinimize,
  onMaximize,
  onSnap,
  onUpdateGeometry,
  children,
}: WindowFrameProps) {
  if (win.minimized) return null;

  const app = APPS.find((a) => a.id === win.appId) || APPS[0];
  const customIconColor = resolveIconColor(iconColors, app.id);

  const handleTitleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button') || win.maximized) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.x;
    const origY = win.y;

    const onMove = (ev: MouseEvent) => {
      onUpdateGeometry(win.id, {
        x: Math.max(0, origX + (ev.clientX - startX)),
        y: Math.max(0, origY + (ev.clientY - startY)),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (win.maximized) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = win.w;
    const origH = win.h;

    const onMove = (ev: MouseEvent) => {
      onUpdateGeometry(win.id, {
        w: Math.max(win.minW, origW + (ev.clientX - startX)),
        h: Math.max(win.minH, origH + (ev.clientY - startY)),
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const geometryStyle: React.CSSProperties = win.maximized
    ? {
        zIndex: win.z,
        left: '8px',
        top: '8px',
        width: 'calc(100% - 16px)',
        height: 'calc(100% - 16px)',
      }
    : {
        zIndex: win.z,
        left: `${win.x}px`,
        top: `${win.y}px`,
        width: `${win.w}px`,
        height: `${win.h}px`,
      };

  return (
    <section
      data-win-id={win.id}
      onMouseDown={() => onFocus(win.id)}
      style={geometryStyle}
      className={`wryxos-window pointer-events-auto absolute flex flex-col rounded-xl overflow-hidden wryxos-glass border bg-light-surface-container-lowest/92 dark:bg-dark-surface-container-low/92 ${
        isFocused
          ? 'border-light-primary/50 dark:border-dark-primary/55 shadow-2xl'
          : 'border-light-outline-variant/60 dark:border-dark-outline-variant/70 shadow-lg opacity-95'
      }`}
    >
      {/* Window Titlebar */}
      <div
        onDoubleClick={() => onMaximize(win.id)}
        onMouseDown={handleTitleMouseDown}
        className="win-titlebar h-10 px-gutter-md flex items-center justify-between bg-light-surface-container-low/80 dark:bg-dark-surface-container/85 border-b border-light-outline-variant/50 dark:border-dark-outline-variant/60 cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-gutter-sm min-w-0">
          <span
            style={customIconColor ? { color: customIconColor } : undefined}
            className={`material-symbols-outlined text-[16px] ${customIconColor ? '' : app.color}`}
          >
            {app.icon}
          </span>
          <span className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
            {win.title}
          </span>
        </div>

        <div className="flex items-center gap-gutter-xs shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSnap(win.id, 'left');
            }}
            title="Snap Left"
            className="hidden sm:inline-flex p-1 rounded-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            <span className="material-symbols-outlined text-[15px]">left_panel_open</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSnap(win.id, 'right');
            }}
            title="Snap Right"
            className="hidden sm:inline-flex p-1 rounded-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            <span className="material-symbols-outlined text-[15px]">right_panel_open</span>
          </button>

          <span className="hidden sm:inline-block h-3.5 w-px bg-light-outline-variant/60 dark:bg-dark-outline-variant/60 mx-gutter-xs" />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMinimize(win.id);
              }}
              aria-label={`Minimize ${win.title}`}
              title="Minimize"
              className="group w-6 h-6 rounded-sm flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors"
            >
              <span className="w-3 h-0.5 rounded-full bg-light-on-surface-variant dark:bg-dark-on-surface-variant group-hover:bg-light-primary dark:group-hover:bg-cyan-glow transition-colors" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMaximize(win.id);
              }}
              aria-label={`Maximize ${win.title}`}
              title="Maximize"
              className="group w-6 h-6 rounded-sm flex items-center justify-center hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-sm border border-light-on-surface-variant dark:border-cyber-neon group-hover:border-light-primary dark:group-hover:border-cyber-neon transition-colors" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose(win.id);
              }}
              aria-label={`Close ${win.title}`}
              title="Close"
              className="group w-6 h-6 rounded-sm flex items-center justify-center hover:bg-light-error/15 dark:hover:bg-dark-error/20 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px] text-light-on-surface-variant dark:text-dark-on-surface-variant group-hover:text-light-error dark:group-hover:text-dark-error transition-colors">
                close
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Window Body */}
      <div className="win-body flex-1 overflow-hidden flex flex-col">{children}</div>

      {/* Resize Handle */}
      {!win.maximized && (
        <div
          onMouseDown={handleResizeMouseDown}
          aria-hidden="true"
          className="win-resize-handle absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize"
        />
      )}
    </section>
  );
}
