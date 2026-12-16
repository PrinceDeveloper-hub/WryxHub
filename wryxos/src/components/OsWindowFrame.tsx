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
}) => {
  const windowRef = useRef<HTMLElement>(null);

  if (!win.isOpen || win.isMinimized) {
    return null;
  }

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
      const nextX = Math.max(0, origX + (ev.clientX - startX));
      const nextY = Math.max(0, origY + (ev.clientY - startY));
      onMove(win.id, nextX, nextY);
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
      const nextW = Math.max(340, origW + (ev.clientX - startX));
      const nextH = Math.max(220, origH + (ev.clientY - startY));
      onResize(win.id, nextW, nextH);
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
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
      style={style}
      className={`os-window absolute min-w-[320px] min-h-[220px] rounded-lg ${bgClassName} backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex flex-col overflow-hidden select-none`}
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
            <div className="flex items-center gap-1.5 ml-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMinimize(win.id);
                }}
                aria-label={`Minimize ${win.title}`}
                className="w-3 h-3 rounded-full bg-warning hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMaximize(win.id);
                }}
                aria-label={`Maximize ${win.title}`}
                className="w-3 h-3 rounded-full bg-success hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose(win.id);
                }}
                aria-label={`Close ${win.title}`}
                className="w-3 h-3 rounded-full bg-danger hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white"
              />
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
