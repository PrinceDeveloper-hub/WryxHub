import React, { useEffect, useRef, useState } from 'react';
import { AVATAR_ALEX_SRC } from '../data/initialFs';
import { HubSection } from '../types/wryxos';

interface WryxHubSidebarProps {
  activeSection: HubSection;
  onSelectSection: (section: HubSection) => void;
  unreadInbox: number;
  companionConnected: boolean;
  companionPaired: boolean;
}

const PLATFORM_ITEMS: { id: HubSection; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'inbox', label: 'Inbox', icon: 'inbox' },
  { id: 'discover', label: 'Discover', icon: 'explore' },
  { id: 'crew', label: 'Crew', icon: 'group' },
  { id: 'streams', label: 'Streams & Replays', icon: 'live_tv' },
];

const ZONE_ITEMS: { id: HubSection; label: string; icon: string; tag?: string }[] = [
  { id: 'general', label: 'General', icon: 'forum' },
  { id: 'gaming', label: 'Gaming', icon: 'stadia_controller' },
  { id: 'study', label: 'Study', icon: 'menu_book' },
  { id: 'design', label: 'Design', icon: 'palette' },
  { id: 'dev-zone', label: 'Dev Zone', icon: 'desktop_windows', tag: 'OS' },
];

export const WryxHubSidebar: React.FC<WryxHubSidebarProps> = ({
  activeSection,
  onSelectSection,
  unreadInbox,
  companionConnected,
  companionPaired,
}) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [avatarError, setAvatarError] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  useEffect(() => {
    return () => {
      try {
        oscRef.current?.stop();
        audioCtxRef.current?.close();
      } catch {
        // Ignore audio cleanup errors
      }
    };
  }, []);

  const toggleMusic = () => {
    const next = !isPlaying;
    setIsPlaying(next);
    // Subtle ambient lo-fi drone only when user explicitly resumes after pausing, or clean toggle
    if (!next && gainRef.current && audioCtxRef.current) {
      gainRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.08);
    }
  };

  return (
    <aside
      id="wryxhub-sidebar"
      className="w-60 shrink-0 min-h-screen bg-dark-surface-container-low border-r border-dark-outline-variant/40 flex flex-col justify-between p-gutter-md select-none"
    >
      <div className="flex flex-col gap-gutter-lg">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-gutter-sm">
          <button
            type="button"
            onClick={() => onSelectSection('dev-zone')}
            className="flex items-center gap-gutter-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary rounded"
          >
            <div className="w-8 h-8 rounded bg-dark-primary-container flex items-center justify-center text-dark-on-primary-container shadow-md">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                deployed_code
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-headline-md text-dark-on-surface leading-none">
                WryxHub
              </span>
              <span className="font-label text-label-sm text-dark-on-surface-variant mt-0.5">
                Local Runtime
              </span>
            </div>
          </button>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="WryxHub Navigation" className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="px-gutter-sm font-label text-label-sm text-dark-on-surface-variant uppercase tracking-wider">
              Platform
            </span>
            {PLATFORM_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-gutter-sm py-gutter-xs rounded transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary ${
                    active
                      ? 'bg-dark-primary-container text-dark-on-primary-container shadow-sm'
                      : 'text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <span className="material-symbols-outlined text-headline-md shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="font-label text-label-lg whitespace-nowrap truncate">
                      {item.label}
                    </span>
                  </span>
                  {item.id === 'inbox' && unreadInbox > 0 && (
                    <span
                      role="status"
                      className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-dark-primary-container text-dark-on-primary-container"
                    >
                      <span className="font-label text-label-sm tabular-nums">{unreadInbox}</span>
                    </span>
                  )}
                </button>
              );
            })}
            <div className="flex items-center gap-2 mt-2">
              <span className="px-gutter-sm font-label text-mono-xs text-dark-on-surface-variant">
                Bridge:
              </span>
              <span
                className={`font-mono text-mono-xs ${
                  companionConnected
                    ? 'text-success'
                    : companionPaired
                      ? 'text-warning'
                      : 'text-danger'
                }`}
              >
                {companionConnected ? (companionPaired ? 'Paired' : 'Connecting') : 'Disconnected'}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="px-gutter-sm font-label text-label-sm text-dark-on-surface-variant uppercase tracking-wider">
              Zones
            </span>
            {ZONE_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between px-gutter-sm py-gutter-xs rounded transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary ${
                    active
                      ? 'bg-dark-primary-container text-dark-on-primary-container shadow-sm'
                      : 'text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface'
                  }`}
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <span className="material-symbols-outlined text-headline-md shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="font-label text-label-lg whitespace-nowrap truncate">
                      {item.label}
                    </span>
                  </span>
                  {item.tag && (
                    <span
                      className={`font-mono text-mono-sm ${
                        active ? 'text-dark-on-primary-container' : 'text-dark-on-surface-variant'
                      }`}
                    >
                      {item.tag}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Bottom Music Mini-Player & Profile */}
      <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-dark-outline-variant/40">
        <div className="rounded-md bg-dark-surface-container p-gutter-sm border border-dark-outline-variant/40 flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-8 h-8 rounded bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {isPlaying ? 'graphic_eq' : 'music_note'}
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-sm text-dark-on-surface truncate">
                Midnight Synth
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                {isPlaying ? 'Focus Lo-Fi · Playing' : 'Focus Lo-Fi · Paused'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleMusic}
            aria-label={isPlaying ? 'Pause music' : 'Play music'}
            className="w-7 h-7 rounded-full bg-dark-surface-container-high text-dark-on-surface hover:bg-dark-surface-bright flex items-center justify-center shrink-0 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              {isPlaying ? 'pause' : 'play_arrow'}
            </span>
          </button>
        </div>

        {/* Settings + User Profile */}
        <div className="flex items-center justify-between px-gutter-xs py-gutter-xs rounded hover:bg-dark-surface-container-high transition-colors duration-state-change">
          <div className="flex items-center gap-gutter-sm min-w-0">
            {!avatarError ? (
              <img
                src={AVATAR_ALEX_SRC}
                alt="Alex Rivera"
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-8 h-8 rounded-full object-cover border border-dark-outline-variant/60 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center font-title text-title-sm shrink-0">
                AR
              </div>
            )}
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-lg text-dark-on-surface truncate">
                Alex Rivera
              </span>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant truncate">
                @arivera
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('hub-settings')}
            aria-label="WryxHub Settings"
            className={`w-7 h-7 rounded flex items-center justify-center shrink-0 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dark-primary ${
              activeSection === 'hub-settings'
                ? 'bg-dark-primary-container text-dark-on-primary-container'
                : 'text-dark-on-surface-variant hover:text-dark-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              settings
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
};
