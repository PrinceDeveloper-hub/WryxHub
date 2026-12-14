import { useState } from 'react';
import { StoreApp } from '../../types/os';

interface WryxOSStoreAppProps {
  apps: StoreApp[];
  onToggleInstall: (id: string) => void;
}

export function WryxOSStoreApp({ apps, onToggleInstall }: WryxOSStoreAppProps) {
  const [cat, setCat] = useState<'All' | 'Security' | 'Developer' | 'Workspace'>('All');
  const filtered = apps.filter((a) => cat === 'All' || a.cat === cat);

  return (
    <div className="flex-1 p-gutter-lg overflow-y-auto wryxos-scroll space-y-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <h2 className="font-headline text-headline-md">WryxOS Store</h2>
        <div className="flex gap-gutter-xs">
          {(['All', 'Security', 'Developer', 'Workspace'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-gutter-md py-1 rounded-full font-label text-label-sm transition-colors ${
                cat === c
                  ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                  : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        {filtered.map((a) => (
          <div
            key={a.id}
            className="p-gutter-lg rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-col justify-between gap-gutter-md"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="font-headline text-title-lg">{a.name}</span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  v{a.ver}
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                {a.desc}
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onToggleInstall(a.id)}
                className={`px-gutter-md py-1 rounded-DEFAULT font-label text-label-lg ${
                  a.installed
                    ? 'bg-cyber-neon/20 text-cyber-neon'
                    : 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary'
                }`}
              >
                {a.installed ? 'Installed' : 'Install'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
