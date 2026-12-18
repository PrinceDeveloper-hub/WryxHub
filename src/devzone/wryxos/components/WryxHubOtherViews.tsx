import React from 'react';
import { HubSection } from '../types/wryxos';

interface WryxHubOtherViewsProps {
  section: HubSection;
  onReturnToDevZone: () => void;
  onClearInbox: () => void;
  unreadInbox: number;
}

const SECTION_META: Record<
  Exclude<HubSection, 'dev-zone'>,
  { title: string; subtitle: string; icon: string; items: { label: string; detail: string; meta: string }[] }
> = {
  overview: {
    title: 'WryxHub Overview',
    subtitle: 'Workspace activity, local WryxOS runtime, and recent updates.',
    icon: 'dashboard',
    items: [
      { label: 'WryxOS (in-browser runtime)', detail: 'React 19 + KERNEXT WASM · local browser tab, no remote VM', meta: 'Running' },
      { label: 'WryxOS Workspace', detail: 'Files and settings persist locally in the browser (WryxFS + OPFS/IndexedDB)', meta: 'Local' },
      { label: 'WryxBridge Companion (optional)', detail: 'Windows companion for WSL Linux shells over loopback WebSocket', meta: 'Optional' },
    ],
  },
  inbox: {
    title: 'Workspace Inbox',
    subtitle: 'Notifications, pull request reviews, and workspace events.',
    icon: 'inbox',
    items: [
      { label: 'Recovery Points', detail: 'Create and restore WryxFS snapshots from Settings → Recovery.', meta: 'Local' },
      { label: 'PR #142 · Add KERNEXT multi-tab PTY', detail: 'Merged into main by @arivera.', meta: '06:15 AM' },
      { label: 'Workspace Layout', detail: 'Settings, packages and offline cache are available in WryxOS Settings.', meta: 'Yesterday' },
    ],
  },
  discover: {
    title: 'Discover Templates',
    subtitle: 'Starter workspaces and reference material.',
    icon: 'explore',
    items: [
      { label: 'WryxOS Desktop Starter', detail: 'React 19 + Vite + TypeScript workspace for building in-app apps.', meta: 'Template' },
      { label: 'KERNEXT Shell Notes', detail: 'Reference material for the WryxSH browser shell and WSL bridge.', meta: 'Template' },
      { label: 'WryxFS File Workflows', detail: 'Examples for working with the shared WryxFS filesystem.', meta: 'Template' },
    ],
  },
  crew: {
    title: 'Crew',
    subtitle: 'Collaborators with shared access to Dev Zone sessions.',
    icon: 'group',
    items: [
      { label: 'Alex Rivera (@arivera)', detail: 'Workspace Owner · Dev Zone', meta: 'Online' },
      { label: 'Maya Lin (@mlin)', detail: 'Systems Engineer · Design & Dev Zone', meta: 'Online' },
      { label: 'Devon Patel (@dpatel)', detail: 'Infrastructure · Study Zone', meta: 'Away' },
    ],
  },
  streams: {
    title: 'Streams & Replays',
    subtitle: 'Recorded sessions and pair-programming rooms.',
    icon: 'live_tv',
    items: [
      { label: 'WryxOS Compositor Refactor', detail: '42m session · WryxOS desktop walkthrough', meta: 'Replay Ready' },
      { label: 'Convex Token Provisioner Walkthrough', detail: '18m session · PTY + Code Editor', meta: 'Replay Ready' },
    ],
  },
  general: {
    title: 'General Zone',
    subtitle: 'Team announcements and cross-zone discussion threads.',
    icon: 'forum',
    items: [
      { label: 'WryxOS Release Notes', detail: 'Boot manager, WryxFS mounts and Linux Integration updates.', meta: 'Pinned' },
    ],
  },
  gaming: {
    title: 'Gaming Zone',
    subtitle: 'Low-latency WebRTC & stream lounge.',
    icon: 'stadia_controller',
    items: [
      { label: 'After-Hours Retro Arcade', detail: 'Community game night · browser WebRTC lounge.', meta: 'Idle' },
    ],
  },
  study: {
    title: 'Study Zone',
    subtitle: 'Quiet focus rooms and shared reading notes.',
    icon: 'menu_book',
    items: [
      { label: 'Distributed Systems Reading Group', detail: 'Notes & architecture diagrams in /Documents.', meta: 'Thursday' },
    ],
  },
  design: {
    title: 'Design Zone',
    subtitle: 'WryxOS visual tokens, Stitch specs, and component library.',
    icon: 'palette',
    items: [
      { label: 'Dark Glassmorphism Token System', detail: 'Space Grotesk · Ubuntu · Space Mono · Violet/Cobalt', meta: 'v2.4' },
    ],
  },
  'hub-settings': {
    title: 'WryxHub Account & Workspace Settings',
    subtitle: 'Manage @arivera workspace preferences.',
    icon: 'settings',
    items: [
      { label: 'SSH Public Key', detail: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... arivera@wryxhub', meta: 'Verified' },
      { label: 'WryxBridge Companion', detail: 'Local loopback WebSocket (127.0.0.1:9443) for optional WSL integration.', meta: 'Local' },
    ],
  },
};

export const WryxHubOtherViews: React.FC<WryxHubOtherViewsProps> = ({
  section,
  onReturnToDevZone,
  onClearInbox,
  unreadInbox,
}) => {
  if (section === 'dev-zone') return null;
  const info = SECTION_META[section];

  return (
    <main className="flex-1 min-w-0 min-h-screen flex flex-col bg-dark-surface p-gutter-lg gap-gutter-lg">
      <div className="max-w-4xl w-full mx-auto flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-dark-outline-variant/40">
          <div className="flex items-center gap-gutter-md">
            <div className="w-11 h-11 rounded-md bg-dark-primary-container/25 border border-dark-primary/40 flex items-center justify-center text-dark-primary">
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                {info.icon}
              </span>
            </div>
            <div>
              <h1 className="font-headline text-headline-lg text-dark-on-surface">{info.title}</h1>
              <p className="font-body text-body-md text-dark-on-surface-variant">{info.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm">
            {section === 'inbox' && unreadInbox > 0 && (
              <button
                type="button"
                onClick={onClearInbox}
                className="px-3 py-1.5 rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-bright font-label text-label-lg transition-colors"
              >
                Mark All Read
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToDevZone}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-dark-primary-container text-dark-on-primary-container hover:bg-dark-primary hover:text-dark-on-primary font-label text-label-lg transition-colors"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                desktop_windows
              </span>
              <span>Open WryxOS Dev Zone</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col divide-y divide-dark-outline-variant/30 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant/50 overflow-hidden">
          {info.items.map((item) => (
            <div
              key={item.label}
              className="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md hover:bg-dark-surface-container transition-colors"
            >
              <div className="flex flex-col gap-1">
                <span className="font-title text-title-sm text-dark-on-surface">{item.label}</span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  {item.detail}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-dark-primary tabular-nums">
                {item.meta}
              </span>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
};
