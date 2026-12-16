import React from 'react';
import { WindowLayoutMode } from '../../types/wryxos';

interface SettingsAppProps {
  scrimLevel: 'subtle' | 'deep';
  onToggleScrim: () => void;
  layoutMode: WindowLayoutMode;
  onSelectLayout: (mode: WindowLayoutMode) => void;
  onEnterFullscreen: () => void;
}

export const SettingsApp: React.FC<SettingsAppProps> = ({
  scrimLevel,
  onToggleScrim,
  layoutMode,
  onSelectLayout,
  onEnterFullscreen,
}) => {
  return (
    <div className="flex-1 p-gutter-md flex flex-col gap-gutter-md overflow-auto">
      <div className="flex items-center justify-between p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
        <div>
          <span className="font-title text-title-sm text-dark-on-surface block">
            Desktop Appearance
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Dark Glassmorphism · Violet/Cobalt ({scrimLevel === 'subtle' ? 'Standard Scrim' : 'Deep Scrim'})
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleScrim}
          className="px-2.5 py-1 rounded bg-dark-primary-container/25 border border-dark-primary/40 font-mono text-mono-sm text-dark-primary hover:bg-dark-primary-container/40"
        >
          Toggle Scrim
        </button>
      </div>

      <div className="flex items-center justify-between p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40">
        <div>
          <span className="font-title text-title-sm text-dark-on-surface block">
            VM Isolation Mode
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            Per-user KVM namespace &amp; encrypted volume
          </span>
        </div>
        <span className="font-mono text-mono-sm text-success">Enforced</span>
      </div>

      <div className="p-gutter-sm rounded bg-dark-surface-container border border-dark-outline-variant/40 flex flex-col gap-gutter-sm">
        <span className="font-title text-title-sm text-dark-on-surface block">
          Workspace Layout Presets
        </span>
        <div className="grid grid-cols-2 gap-gutter-xs">
          {(
            [
              { id: 'desktop', label: 'Multi-Window Desktop' },
              { id: 'focused-terminal', label: 'Linux Terminal' },
              { id: 'focused-editor', label: 'Code Editor' },
              { id: 'focused-monitor', label: 'System Monitor' },
            ] as const
          ).map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectLayout(preset.id)}
              className={`px-2.5 py-1.5 rounded font-label text-label-sm border text-left transition-colors ${
                layoutMode === preset.id
                  ? 'bg-dark-primary-container text-dark-on-primary-container border-dark-primary'
                  : 'bg-dark-surface-container-high text-dark-on-surface border-dark-outline-variant/40 hover:bg-dark-surface-bright'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onEnterFullscreen}
          className="w-full py-1.5 rounded bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm hover:opacity-90 transition-opacity"
        >
          Launch Fullscreen noVNC Stream
        </button>
      </div>
    </div>
  );
};
