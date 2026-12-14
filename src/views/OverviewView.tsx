import React, { useState } from 'react';
import { IMAGES } from '../data/mockData';
import { WorkspaceScreen } from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface OverviewViewProps {
  userAvatar?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onOpenCreateParty: () => void;
  onStartMeeting: () => void;
  onSelectZone: (zoneId: string) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  userAvatar,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onOpenCreateParty,
  onStartMeeting,
  onSelectZone,
  onNavigate,
  onShowToast,
}) => {
  const [rsvped, setRsvped] = useState(false);

  return (
    <>
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          searchPlaceholder="Search anything..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Workspace overview"
          className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h1 className="font-headline text-headline-md text-dark-on-surface">
                Command Overview
              </h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Real-time pulse across your zones, active voice rooms, and saved streams.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCreateParty}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity"
            >
              <Icon name="add" size={16} />
              <span className="font-label text-label-sm whitespace-nowrap">New Party</span>
            </button>
          </div>

          {/* 4 Metric Cards - tighter */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
            <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Squad Online
                </span>
                <Icon name="group" size={18} className="text-online" />
              </div>
              <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                148
              </span>
              <span className="font-body text-body-sm text-dark-tertiary tabular-nums">
                +14% vs yesterday
              </span>
            </article>

            <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-dark-on-surface-variant">
                  Live Parties
                </span>
                <Icon name="sensors" size={16} className="text-dark-secondary" />
              </div>
              <span className="font-headline text-headline-md text-dark-on-surface tabular-nums">
                6
              </span>
              <span className="font-body text-body-sm text-dark-secondary">
                24 members in voice
              </span>
            </article>

            <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-dark-on-surface-variant">
                  Hours Streamed
                </span>
                <Icon name="live_tv" size={16} className="text-dark-primary" />
              </div>
              <span className="font-headline text-headline-md text-dark-on-surface tabular-nums">
                18.4h
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                1080p · 60fps avg
              </span>
            </article>

            <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-dark-on-surface-variant">
                  Saved Replays
                </span>
                <Icon name="video_library" size={16} className="text-dark-secondary" />
              </div>
              <span className="font-headline text-headline-md text-dark-on-surface tabular-nums">
                42
              </span>
              <span className="font-body text-body-sm text-dark-primary">
                9 highlights this week
              </span>
            </article>
          </div>

          {/* Active Zones Pulse - tighter */}
          <div className="flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">
              Active Zones
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
                    <Icon name="sports_esports" size={18} />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <h3 className="font-title text-title-sm text-dark-on-surface">
                      Gaming Zone
                    </h3>
                    <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                      64 online · Cyber-Arena Scrim live
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectZone('gaming')}
                  className="px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-surface-container-highest transition-colors"
                >
                  <span className="font-label text-label-sm">Enter</span>
                </button>
              </article>

              <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-dark-secondary-container text-dark-on-secondary-container clay-pill flex items-center justify-center shrink-0">
                    <Icon name="code" size={18} />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <h3 className="font-title text-title-sm text-dark-on-surface">
                      Dev Zone
                    </h3>
                    <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                      38 online · HUD telemetry review
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectZone('dev')}
                  className="px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-surface-container-highest transition-colors"
                >
                  <span className="font-label text-label-sm">Enter</span>
                </button>
              </article>
            </div>
          </div>

          {/* Upcoming Sessions - tighter */}
          <div className="flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">
              Upcoming Sessions
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-dark-surface-container-lowest clay-inset text-dark-primary flex items-center justify-center shrink-0">
                    <Icon name="calendar_month" size={16} />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-sm text-dark-on-surface truncate">
                      DevSquad Sprint Sync
                    </span>
                    <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                      Today · 5:00 PM · General
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onStartMeeting}
                  className="px-gutter-sm py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 shrink-0"
                >
                  <span className="font-label text-label-sm">Join</span>
                </button>
              </article>

              <article className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-dark-surface-container-lowest clay-inset text-dark-tertiary flex items-center justify-center shrink-0">
                    <Icon name="emoji_events" size={16} />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-sm text-dark-on-surface truncate">
                      Crystal Citadel Raid
                    </span>
                    <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
                      Tonight · 9:30 PM · Gaming
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRsvped((prev) => !prev);
                    onShowToast(
                      rsvped
                        ? 'RSVP removed for Crystal Citadel Raid.'
                        : 'Locked in! RSVP confirmed for Crystal Citadel Raid.'
                    );
                  }}
                  className={`px-gutter-sm py-1.5 rounded-lg shrink-0 transition-colors ${
                    rsvped
                      ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                      : 'bg-dark-surface-container-high clay-pill text-dark-on-surface'
                  }`}
                >
                  <span className="font-label text-label-sm">
                    {rsvped ? 'Going' : 'RSVP'}
                  </span>
                </button>
              </article>
            </div>
          </div>
        </section>
      </MotionMain>

      {/* 3. RIGHT SIDEBAR — LIVE ACTIVITY */}
      <MotionAside
        aria-label="Live activity and top contributors"
        className="h-full flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">
              Squad Pulse
            </h2>
            <span className="px-gutter-xs py-1 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container">
              <span className="font-label text-label-sm">Live Feed</span>
            </span>
          </div>

          <ul className="flex flex-col gap-1.5">
            <li className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-start gap-gutter-sm">
              <SafeImage
                src={IMAGES.avatarRiya}
                alt="Riya Sharma"
                fallbackText="RS"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-sm text-dark-on-surface">
                  Riya Sharma
                </span>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Uploaded Crystal Citadel Raid Clear VOD in Gaming.
                </p>
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  12m ago
                </span>
              </div>
            </li>

            <li className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-start gap-gutter-sm">
              <SafeImage
                src={IMAGES.avatarAarav}
                alt="Aarav"
                fallbackText="AA"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-sm text-dark-on-surface">
                  Aarav
                </span>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Clipped Neon District 1v4 Clutch highlight.
                </p>
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  28m ago
                </span>
              </div>
            </li>

            <li className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-start gap-gutter-sm">
              <SafeImage
                src={userAvatar || IMAGES.avatarTrishit}
                alt="Trishit Karmakar"
                fallbackText="TK"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-sm text-dark-on-surface">
                  Trishit Karmakar
                </span>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Started 1080p · 60fps screen share in Arena Sync.
                </p>
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  45m ago
                </span>
              </div>
            </li>
          </ul>
        </div>

        <div className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-dark-on-surface">
              Weekly Stream Goal
            </span>
            <span className="font-body text-body-sm text-dark-tertiary tabular-nums">
              18.4 / 20 hrs
            </span>
          </div>
          <span className="px-gutter-xs py-1 rounded-lg bg-dark-surface-container-lowest clay-inset font-mono text-mono-sm text-dark-secondary tabular-nums">
            92%
          </span>
        </div>
      </MotionAside>
    </>
  );
};
