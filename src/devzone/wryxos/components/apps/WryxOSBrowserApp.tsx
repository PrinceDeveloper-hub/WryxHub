import React, { useEffect, useState } from 'react';
import { BrowserTab } from '../../types/os';

export function WryxOSBrowserApp() {
  const [tabs, setTabs] = useState<BrowserTab[]>([
    { id: 'b1', title: 'WryxOS Start', url: 'wryxos://start' },
    { id: 'b2', title: 'Security Briefing', url: 'wryxos://security' },
  ]);
  const [activeId, setActiveId] = useState('b1');
  const activeTab = tabs.find((t) => t.id === activeId) || tabs[0];
  const [urlInput, setUrlInput] = useState(activeTab.url);

  useEffect(() => {
    setUrlInput(activeTab.url);
  }, [activeTab.id, activeTab.url]);

  const navigateTab = (url: string, title?: string) => {
    const cleanTitle = title || url.replace('wryxos://', '').toUpperCase() || 'WryxOS';
    setTabs((prev) =>
      prev.map((t) => (t.id === activeTab.id ? { ...t, url, title: cleanTitle } : t))
    );
  };

  const addTab = () => {
    const id = 'b' + Date.now();
    setTabs((prev) => [...prev, { id, title: 'New Tab', url: 'wryxos://start' }]);
    setActiveId(id);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateTab(urlInput.trim() || 'wryxos://start');
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="px-gutter-md py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center gap-gutter-xs overflow-x-auto wryxos-scroll shrink-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveId(t.id)}
            className={`px-gutter-md py-1 rounded-DEFAULT font-label text-label-sm whitespace-nowrap ${
              t.id === activeTab.id
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-sm text-light-on-surface dark:text-dark-on-surface'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
            }`}
          >
            {t.title}
          </button>
        ))}
        <button
          type="button"
          onClick={addTab}
          aria-label="New Browser Tab"
          className="px-2 py-1 font-label text-label-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high rounded-sm"
          title="New Tab"
        >
          +
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="px-gutter-md py-gutter-sm border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center gap-gutter-sm shrink-0"
      >
        <span className="material-symbols-outlined text-[16px] text-cyber-neon">lock</span>
        <input
          type="text"
          aria-label="Browser address bar"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          className="flex-1 px-gutter-md py-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60 dark:border-dark-outline-variant/60 font-mono text-mono-sm focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
        />
      </form>

      <div className="flex-1 p-gutter-xl overflow-y-auto wryxos-scroll">
        {activeTab.url === 'wryxos://security' ? (
          <div className="max-w-xl mx-auto space-y-gutter-md">
            <h2 className="font-headline text-headline-md">WryxOS Security Briefing</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Zero-Trust isolation sandboxes every browser tab and blocks trackers by default.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-2">
              <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                <div className="font-label text-label-lg text-cyber-neon">Enclave Verified</div>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  Each tab process runs in an isolated micro-sandbox with TLS 1.3 strict pinning.
                </p>
              </div>
              <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                <div className="font-label text-label-lg text-cyan-glow">Zero Trackers</div>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                  Telemetry scripts and cross-site beacons are stripped at the DNS resolver layer.
                </p>
              </div>
            </div>
          </div>
        ) : activeTab.url === 'wryxos://docs' ? (
          <div className="max-w-xl mx-auto space-y-gutter-md">
            <h2 className="font-headline text-headline-md">WryxOS Developer Docs</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Build spatial glass applications using WryxOSCompositor tokens, hardware-backed
              enclaves, and local-first file streams.
            </p>
            <pre className="p-gutter-md rounded-lg bg-light-surface-container dark:bg-dark-surface-container font-mono text-mono-sm overflow-x-auto">
{`wryxos-cli create my-spatial-app
wryxos-cli verify --enclave strict`}
            </pre>
          </div>
        ) : (
          <div className="max-w-xl mx-auto text-center space-y-gutter-lg py-gutter-xl">
            <h2 className="font-display text-headline-lg">WryxOS Browser</h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Private, hardware-isolated web engine.
            </p>
            <div className="flex flex-wrap justify-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigateTab('wryxos://security', 'Security Briefing')}
                className="px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 font-label text-label-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              >
                Security Briefing
              </button>
              <button
                type="button"
                onClick={() => navigateTab('wryxos://docs', 'Developer Docs')}
                className="px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 font-label text-label-lg hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
              >
                Developer Docs
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
