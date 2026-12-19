import React, { useRef } from 'react';
import { AppId, WindowState } from '../types/wryxos';

interface OsWindowFrameProps {
  win: WindowState;
  icon: string;
  iconColorClass: string;
  headerRight?: React.ReactNode;
  subHeader?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  onFocus: (id: AppId) => void;
  onMinimize: (id: AppId) => void;
  onMaximize: (id: AppId) => void;
  onClose: (id: AppId) => void;
  onMove: (id: AppId, x: number, y: number) => void;
  onResize: (id: AppId, width: number, height: number) => void;
  bgClassName?: string;
  /** Grid size in pixels; 0 disables snapping. */
  snapGrid?: number;
  animationsEnabled?: boolean;
  dockPosition?: 'bottom' | 'top' | 'left' | 'right';
}

export const OsWindowFrame: React.FC<OsWindowFrameProps> = ({
  win,
  icon,
  iconColorClass,
  headerRight,
  subHeader,
  footer,
  children,
  onFocus,
  onMinimize,
  onMaximize,
  onClose,
  onMove,
  onResize,
  bgClassName = 'bg-dark-surface-container-low/95',
  snapGrid = 0,
  animationsEnabled = true,
  dockPosition,
}) => {
  const windowRef = useRef<HTMLElement>(null);

  if (!win.isOpen || win.isMinimized) {
    return null;
  }

  const snap = (value: number, minimum = 0) => {
    const bounded = Math.max(minimum, value);
    if (snapGrid > 0) return Math.round(bounded / snapGrid) * snapGrid;
    return Math.round(bounded);
  };

  const handleDragMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (win.isMaximized) return;
    e.preventDefault();
    onFocus(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.x;
    const origY = win.y;

    const handleMouseMove = (ev: MouseEvent) => {
      onMove(
        win.id,
        snap(origX + (ev.clientX - startX)),
        snap(origY + (ev.clientY - startY)),
      );
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (win.isMaximized) return;
    e.stopPropagation();
    e.preventDefault();
    onFocus(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origW = win.width;
    const origH = win.height;

    const handleMouseMove = (ev: MouseEvent) => {
      onResize(
        win.id,
        snap(origW + (ev.clientX - startX), 340),
        snap(origH + (ev.clientY - startY), 220),
      );
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const getDockOffset = (dockPos: 'bottom' | 'top' | 'left' | 'right'): { dockWidth: number; dockSide: 'top' | 'bottom' | 'left' | 'right' } => {
    switch (dockPos) {
      case 'bottom': return { dockWidth: 0, dockSide: 'bottom' };
      case 'top': return { dockWidth: 0, dockSide: 'top' };
      case 'left': return { dockWidth: 0, dockSide: 'left' };
      case 'right': return { dockWidth: 0, dockSide: 'right' };
      default: return { dockWidth: 0, dockSide: 'bottom' };
    }
  };

  const style: React.CSSProperties = win.isMaximized
    ? {
        top: 12,
        left: 112,
        width: 'calc(100% - 128px)',
        height: 'calc(100% - 24px)',
        zIndex: win.zIndex,
      }
    : {
        top: win.y,
        left: win.x,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      };

  return (
    <article
      ref={windowRef}
      id={`win-${win.id}`}
      data-app={win.id}
      onMouseDown={() => onFocus(win.id)}
      style={{ ...style, ...(win.isMaximized && dockPosition && getDockOffset(dockPosition).dockSide === 'bottom' ? { bottom: 'auto' } : {}) }}
      className={`os-window absolute min-w-[320px] min-h-[220px] rounded-lg ${bgClassName} backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex flex-col overflow-hidden select-none ${
        animationsEnabled ? 'os-window-animated' : ''
      }`}
    >
      <header
        onMouseDown={handleDragMouseDown}
        onDoubleClick={() => onMaximize(win.id)}
        className="win-titlebar bg-dark-surface-container-high/90 border-b border-dark-outline-variant/40 cursor-move shrink-0 flex flex-col"
      >
        <div className="flex items-center justify-between px-gutter-md py-gutter-sm gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className={`material-symbols-outlined text-body-md shrink-0 ${iconColorClass}`} aria-hidden="true">
              {icon}
            </span>
            <span className="font-title text-title-sm text-dark-on-surface truncate">
              {win.title}
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            {headerRight}
            <div className="flex items-center ml-1 pr-1" style={{ gap: '8px' }}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMaximize(win.id);
                }}
                aria-label={`Maximize ${win.title}`}
                title="Maximize"
                className="group relative rounded-full flex items-center justify-center transition-[filter] duration-150 hover:brightness-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
                style={{ width: 12, height: 12, backgroundColor: '#28c840' }}
              >
                <svg className="opacity-0 group-hover:opacity-100 transition-opacity" width="6" height="6" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M2 2h6v6H2z" fill="none" stroke="#0b4d12" strokeWidth="1.2" />
                </svg>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMinimize(win.id);
                }}
                aria-label={`Minimize ${win.title}`}
                title="Minimize"
                className="group relative rounded-full flex items-center justify-center transition-[filter] duration-150 hover:brightness-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
                style={{ width: 12, height: 12, backgroundColor: '#febc2e' }}
              >
                <svg className="opacity-0 group-hover:opacity-100 transition-opacity" width="6" height="2" viewBox="0 0 10 2" aria-hidden="true">
                  <path d="M1 1h8" fill="none" stroke="#6a4a00" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(win.id);
                }}
                aria-label={`Close ${win.title}`}
                title="Close"
                className="group relative rounded-full flex items-center justify-center transition-[filter] duration-150 hover:brightness-95 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
                style={{ width: 12, height: 12, backgroundColor: '#ff5f57' }}
              >
                <svg className="opacity-0 group-hover:opacity-100 transition-opacity" width="6" height="6" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M2 2l6 6M8 2 2 8" fill="none" stroke="#6a0d0b" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
        {subHeader}
      </header>

      <div className="os-window-body flex-1 flex flex-col min-h-0 select-text overflow-hidden">
        {children}
      </div>

      {footer}

      {!win.isMaximized && (
        <div
          onMouseDown={handleResizeMouseDown}
          aria-hidden="true"
          className="resize-handle absolute right-0 bottom-0 w-4 h-4 cursor-nwse-resize"
        />
      )}
    </article>
  );
};


