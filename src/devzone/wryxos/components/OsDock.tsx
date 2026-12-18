import React from 'react';
import { AppId, WindowLayoutMode, WindowState } from '../types/wryxos';

interface OsDockProps {
  windows: Record<AppId, WindowState>;
  layoutMode: WindowLayoutMode;
  isFullscreen: boolean;
  onDockClick: (appId: AppId) => void;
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

export const OsDock: React.FC<OsDockProps> = ({
  windows,
  layoutMode,
  isFullscreen,
  onDockClick,
}) => {
  const isAppActive = (id: AppId) => {
    if (layoutMode === 'focused-terminal') return id === 'terminal';
    if (layoutMode === 'focused-editor') return id === 'editor';
    if (layoutMode === 'focused-monitor') return id === 'monitor';
    return windows[id]?.isOpen;
  };

  return (
    <div className="relative z-30 pb-gutter-md flex justify-center pointer-events-none shrink-0">
      <nav
        aria-label={isFullscreen ? 'WryxOS Fullscreen Dock' : 'WryxOS Application Dock'}
        className="pointer-events-auto px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-low/85 backdrop-blur-xl border border-dark-outline-variant/60 shadow-2xl flex items-center gap-gutter-sm"
      >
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
              className={`group relative flex flex-col items-center gap-1 p-1.5 rounded-md hover:bg-dark-surface-container-high hover:-translate-y-1 transition-transform duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary ${
                isFocusedLayout ? 'bg-dark-surface-container-high' : ''
              }`}
            >
              <div
                className={`w-11 h-11 rounded-md flex items-center justify-center shadow ${item.boxClass}`}
              >
                <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                  {item.icon}
                </span>
              </div>
              <span
                className={`w-1.5 h-1.5 rounded-full bg-dark-primary transition-opacity ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </button>
          );
        })}

        <div className="w-px h-8 bg-dark-outline-variant/40 mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={() => onDockClick('settings')}
          title="Settings"
          aria-label="Settings"
          className="group relative flex flex-col items-center gap-1 p-1.5 rounded-md hover:bg-dark-surface-container-high hover:-translate-y-1 transition-transform duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
        >
          <div className="w-11 h-11 rounded-md bg-dark-surface-container-high border border-dark-outline-variant/60 flex items-center justify-center text-dark-on-surface shadow">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              tune
            </span>
          </div>
          <span
            className={`w-1.5 h-1.5 rounded-full bg-dark-primary transition-opacity ${
              isAppActive('settings') ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </button>
      </nav>
    </div>
  );
};
