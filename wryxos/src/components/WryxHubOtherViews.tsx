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
    subtitle: 'Workspace activity, active cloud containers, and recent commits.',
    icon: 'dashboard',
    items: [
      { label: 'WryxOS Cloud VM (ubuntu-24.04-lts)', detail: '4 vCPU · 8.0 GB RAM · Running in us-west-2', meta: 'Active' },
      { label: 'wryxhub-cloud-workspace', detail: 'Last deploy synced to convex dev · 0 TypeScript errors', meta: '12m ago' },
      { label: 'noVNC WebSocket Tunnel', detail: 'TLS 1.3 · TightPNG · 14ms RTT', meta: 'Healthy' },
    ],
  },
  inbox: {
    title: 'Workspace Inbox',
    subtitle: 'Notifications, pull request reviews, and VM snapshots.',
    icon: 'inbox',
    items: [
      { label: 'VM Snapshot Completed', detail: 'Daily incremental snapshot /dev/vda1 verified (18.4 GB).', meta: '06:58 AM' },
      { label: 'PR #142 · Add WryxTerm multi-tab PTY', detail: 'Merged into main by @arivera.', meta: '06:15 AM' },
      { label: 'Convex Schema Synced', detail: 'vms table index by_owner deployed cleanly.', meta: 'Yesterday' },
    ],
  },
  discover: {
    title: 'Discover Templates',
    subtitle: 'Pre-configured Linux container images and starter workspaces.',
    icon: 'explore',
    items: [
      { label: 'Ubuntu 24.04 + Docker + Node 22', detail: 'Full-stack TypeScript & container sandbox.', meta: 'Active Image' },
      { label: 'Rust + Cargo + Neovim', detail: 'Systems programming environment with rust-analyzer.', meta: '12 GB Image' },
      { label: 'Python 3.12 + PyTorch CUDA', detail: 'GPU-accelerated ML notebook & terminal.', meta: '24 GB Image' },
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
    subtitle: 'Recorded terminal casts and live noVNC pair-programming rooms.',
    icon: 'live_tv',
    items: [
      { label: 'WryxOS Compositor Refactor', detail: '42m session · 1080p60 noVNC capture', meta: 'Replay Ready' },
      { label: 'Convex Token Provisioner Walkthrough', detail: '18m session · PTY + Code Editor', meta: 'Replay Ready' },
    ],
  },
  general: {
    title: 'General Zone',
    subtitle: 'Team announcements and cross-zone discussion threads.',
    icon: 'forum',
    items: [
      { label: 'Ubuntu 24.04.1 LTS Kernel Upgrade', detail: 'All Dev Zone VMs updated to Linux 6.8.0-45-generic.', meta: 'Pinned' },
    ],
  },
  gaming: {
    title: 'Gaming Zone',
    subtitle: 'Low-latency WebRTC & GPU stream lounge.',
    icon: 'stadia_controller',
    items: [
      { label: 'After-Hours Retro Arcade VM', detail: '60 FPS controller passthrough ready.', meta: 'Idle' },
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
    title: 'WryxHub Account & VM Settings',
    subtitle: 'Manage @arivera workspace preferences and SSH keys.',
    icon: 'settings',
    items: [
      { label: 'SSH Public Key', detail: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... arivera@wryxhub', meta: 'Verified' },
      { label: 'Default Region', detail: 'us-west-2 (Oregon) · 14ms latency', meta: 'Active' },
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
