import React, { useState } from 'react';

interface BrowserAppProps {
  onOpenEditor?: () => void;
  onOpenMonitor?: () => void;
}

const PAGES = [
  {
    url: 'wryxfs:///home/wryx/projects/wryxhub/README.md',
    title: 'WryxOS Browser Preview',
    subtitle: 'Static preview cards — this browser app does not load remote web pages',
    status: 'Preview',
    card1Label: 'Workspace',
    card1Value: '/home/wryx/projects/wryxhub',
    card2Label: 'Filesystem',
    card2Value: 'WryxFS (KERNEXT WASM)',
  },
  {
    url: 'wryxos://about/runtime',
    title: 'WryxOS Runtime',
    subtitle: 'React 19 + Vite in a browser tab — not a VM or container',
    status: 'Local',
    card1Label: 'Shell',
    card1Value: 'KERNEXT (browser shell)',
    card2Label: 'Linux',
    card2Value: 'WSL via WryxBridge (optional)',
  },
];

export const BrowserApp: React.FC<BrowserAppProps> = ({ onOpenEditor, onOpenMonitor }) => {
  const [pageIdx, setPageIdx] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const page = PAGES[pageIdx];

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Browser Address Bar */}
      <div className="px-gutter-md py-gutter-xs bg-dark-surface-container border-b border-dark-outline-variant/40 flex items-center gap-gutter-sm shrink-0">
        <div className="flex items-center gap-1 text-dark-on-surface-variant">
          <button
            type="button"
            onClick={() => setPageIdx((i) => (i === 0 ? 1 : 0))}
            aria-label="Back"
            className="p-0.5 rounded hover:bg-dark-surface-container-high hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <button
            type="button"
            onClick={() => setRefreshCount((c) => c + 1)}
            aria-label="Refresh"
            className="p-0.5 rounded hover:bg-dark-surface-container-high hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              refresh
            </span>
          </button>
        </div>

        <div className="flex-1 px-3 py-1 rounded bg-dark-surface-container-lowest border border-dark-outline-variant/40 flex items-center justify-between gap-2 font-mono text-mono-sm text-dark-on-surface min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-body-sm text-success shrink-0" aria-hidden="true">
              lock
            </span>
            <span className="truncate">{page.url}</span>
          </div>
          {refreshCount > 0 && (
            <span className="text-dark-on-surface-variant shrink-0">#{refreshCount}</span>
          )}
        </div>

            <button
              type="button"
              onClick={() => {
                setPageIdx((i) => (i === 0 ? 1 : 0));
                setRefreshCount(0);
              }}
              className="px-2 py-1 rounded bg-dark-surface-container-high text-dark-on-surface font-mono text-mono-sm hover:bg-dark-surface-bright shrink-0"
            >
              {pageIdx === 0 ? 'About' : 'Workspace'}
            </button>
      </div>

      {/* Browser Page Content */}
      <div className="flex-1 p-gutter-lg bg-dark-surface-container-lowest/70 overflow-auto flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-dark-on-surface">{page.title}</h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant">{page.subtitle}</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-success/20 text-success font-mono text-mono-sm shrink-0">
            {page.status}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
          <div className="p-gutter-md rounded-md bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block mb-1">
              {page.card1Label}
            </span>
            <span className="font-mono text-mono-md text-dark-primary break-all">
              {page.card1Value}
            </span>
          </div>
          <div className="p-gutter-md rounded-md bg-dark-surface-container border border-dark-outline-variant/40">
            <span className="font-label text-label-sm text-dark-on-surface-variant block mb-1">
              {page.card2Label}
            </span>
            <span className="font-mono text-mono-md text-dark-secondary break-all">
              {page.card2Value}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
          {onOpenEditor && (
            <button
              type="button"
              onClick={onOpenEditor}
              className="px-3 py-1.5 rounded bg-dark-primary-container/25 border border-dark-primary/40 text-dark-primary font-label text-label-sm hover:bg-dark-primary-container/40 transition-colors"
            >
              Open WryxCode
            </button>
          )}
          {onOpenMonitor && (
            <button
              type="button"
              onClick={onOpenMonitor}
              className="px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant/40 text-dark-on-surface font-label text-label-sm hover:bg-dark-surface-bright transition-colors"
            >
              Open System Monitor
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
