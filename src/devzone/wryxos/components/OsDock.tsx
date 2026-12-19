import React from 'react';
import { AppId, WindowLayoutMode, WindowState } from '../types/wryxos';

interface OsDockProps {
  windows: Record<AppId, WindowState>;
  layoutMode: WindowLayoutMode;
  isFullscreen: boolean;
  onDockClick: (appId: AppId) => void;
  position?: 'bottom' | 'top' | 'left' | 'right';
  iconSize?: number;
  autoHide?: boolean;
}

const DOCK_ITEMS: {
  id: AppId;
  title: string;
  icon: string;
  boxClass: string;
  showOnlyInFullscreen?: boolean;
}[] = [
  {
    id: 'terminal',
    title: 'Wryxterm',
    icon: 'terminal',
    boxClass: 'bg-dark-surface-container-lowest border border-dark-outline-variant/60 text-success',
  },
  {
    id: 'files',
    title: 'File Manager',
    icon: 'folder',
    boxClass: 'bg-dark-primary-container/25 border border-dark-primary/40 text-dark-primary',
  },
  {
    id: 'browser',
    title: 'Chromium Browser',
    icon: 'public',
    boxClass: 'bg-dark-secondary-container/25 border border-dark-secondary/40 text-dark-secondary',
  },
  {
    id: 'editor',
    title: 'Code Editor',
    icon: 'code',
    boxClass: 'bg-dark-secondary-container/25 border border-dark-secondary/40 text-dark-secondary',
  },
  {
    id: 'monitor',
    title: 'System Monitor',
    icon: 'monitoring',
    boxClass: 'bg-dark-tertiary-container/25 border border-dark-tertiary/40 text-dark-tertiary',
  },
  {
    id: 'wryxpkg',
    title: 'WryxPKG Application Manager',
    icon: 'deployed_code',
    boxClass: 'bg-dark-primary-container/25 border border-dark-primary/40 text-dark-primary',
  },
];

const ICON_SIZE = 48;

export const OsDock: React.FC<OsDockProps> = ({
  windows,
  layoutMode,
  isFullscreen,
  onDockClick,
  position = 'bottom',
  iconSize,
  autoHide = false,
}) => {
  const isAppActive = (id: AppId) => {
    if (layoutMode === 'focused-terminal') return id === 'terminal';
    if (layoutMode === 'focused-editor') return id === 'editor';
    if (layoutMode === 'focused-monitor') return id === 'monitor';
    return windows[id]?.isOpen;
  };

  const isVertical = position === 'left' || position === 'right';
  const size = iconSize ?? ICON_SIZE;
  const iconBoxSize = size - 8;
  const iconFontSize = size * 0.6;

  // Determine dock layout based on position
  const isHPosition = position === 'bottom' || position === 'top';
  const dockContainerClass = `relative z-30 pointer-events-none shrink-0 ${
    isHPosition ? 'pb-gutter-md flex justify-center' : 'flex flex-col items-center h-full'
  } ${autoHide ? 'opacity-0 transition-opacity duration-300 hover:opacity-100' : ''}`;

  const navClass = `pointer-events-auto rounded-xl bg-dark-surface-container-low/85 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex ${
    isHPosition ? 'items-center px-gutter-md py-gutter-sm gap-gutter-sm' : 'flex-col items-center py-gutter-md px-gutter-sm gap-gutter-sm'
  } ${autoHide ? 'group' : ''}`;

  const itemClass = `group relative flex ${isVertical ? 'flex-row' : 'flex-col'} items-center gap-1.5 p-1.5 rounded-md hover:bg-dark-surface-container-high transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary`;

  const iconBoxClass = `rounded-md flex items-center justify-center shadow`;

  return (
    <div className={dockContainerClass} role="navigation" aria-label={isFullscreen ? 'WryxOS Fullscreen Dock' : 'WryxOS Application Dock'}>
      <nav className={navClass}>
        {DOCK_ITEMS.map((item) => {
          const active = isAppActive(item.id);
          const isFocusedLayout =
            (layoutMode === 'focused-terminal' && item.id === 'terminal') ||
            (layoutMode === 'focused-editor' && item.id === 'editor') ||
            (layoutMode === 'focused-monitor' && item.id === 'monitor');

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onDockClick(item.id)}
              title={item.title}
              aria-label={item.title}
              className={`${itemClass} ${isFocusedLayout ? 'bg-dark-surface-container-high' : ''}`}
              style={isVertical ? { width: 'calc(100% - 8px)' } : undefined}
            >
              <div
                className={`${iconBoxClass} ${item.boxClass}`}
                style={{
                  width: iconBoxSize,
                  height: iconBoxSize,
                  minWidth: iconBoxSize,
                  minHeight: iconBoxSize,
                }}
              >
                <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: iconFontSize }}>
                  {item.icon}
                </span>
              </div>
              <span
                className={`w-1.5 h-1.5 rounded-full bg-dark-primary transition-opacity ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              />
              {isVertical && (
                <span className="font-label text-label-sm text-dark-on-surface truncate max-w-[120px] ml-1">
                  {item.title}
                </span>
              )}
            </button>
          );
        })}

        <div className={`bg-dark-outline-variant/40 mx-1 ${isVertical ? 'w-8 h-px' : 'w-px h-8'}`} aria-hidden="true" />

        <button
          type="button"
          onClick={() => onDockClick('settings')}
          title="Settings"
          aria-label="Settings"
          className={`${itemClass} ${isAppActive('settings') ? 'bg-dark-surface-container-high' : ''}`}
          style={isVertical ? { width: 'calc(100% - 8px)' } : undefined}
        >
          <div
            className={`${iconBoxClass} bg-dark-surface-container-high border border-dark-outline-variant/60 text-dark-on-surface`}
            style={{
              width: iconBoxSize,
              height: iconBoxSize,
              minWidth: iconBoxSize,
              minHeight: iconBoxSize,
            }}
          >
            <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: iconFontSize }}>
              tune
            </span>
          </div>
          <span
            className={`w-1.5 h-1.5 rounded-full bg-dark-primary transition-opacity ${
              isAppActive('settings') ? 'opacity-100' : 'opacity-0'
            }`}
          />
          {isVertical && (
            <span className="font-label text-label-sm text-dark-on-surface truncate max-w-[120px] ml-1">
              Settings
            </span>
          )}
        </button>
      </nav>
    </div>
  );
};