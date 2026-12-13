import React, { useState } from 'react';
import { IMAGES } from '../data/mockData';
import { WorkspaceScreen } from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface CrewViewProps {
  userAvatar?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onSelectZone: (zoneId: string) => void;
  onShowToast: (msg: string) => void;
}

export const CrewView: React.FC<CrewViewProps> = ({
  userAvatar,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onStartMeeting,
  onNavigate,
  onSelectZone,
  onShowToast,
}) => {
  const [readyChecked, setReadyChecked] = useState(false);
  const [extraChannels, setExtraChannels] = useState<string[]>([]);

  const handleAddChannel = () => {
    const nextNum = extraChannels.length + 1;
    const name = `#scrim-prep-${nextNum}`;
    setExtraChannels((prev) => [...prev, name]);
    onShowToast(`Created channel ${name} in Apex Cyber Squad.`);
  };

  return (
    <>
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search crew channels or messages..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onShowToast('4 of 4 squad members online in Apex Cyber Squad.')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Crew channels and squad lobby"
          className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          {/* Crew Identity Header */}
          <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <span className="w-12 h-12 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
                <Icon name="groups" size={24} />
              </span>
              <div className="flex flex-col">
                <div className="flex items-center gap-gutter-sm">
                  <h1 className="font-headline text-headline-lg text-dark-on-surface">
                    Crew
                  </h1>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm tabular-nums">
                    8 Online
                  </span>
                </div>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Apex Cyber Squad · Voice, strategy & stream channels
                </p>
              </div>
            </div>

            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={handleAddChannel}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest transition-colors"
              >
                <Icon name="add" size={16} className="text-dark-secondary" />
                <span className="font-label text-label-md whitespace-nowrap">
                  New Channel
                </span>
              </button>
              <button
                type="button"
                onClick={() => onShowToast('Crew invite link copied: https://wryxhub.gg/join/apex-cyber')}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity"
              >
                <Icon name="person_add" size={16} />
                <span className="font-label text-label-md">Invite</span>
              </button>
            </div>
          </div>

          {/* Crew Channels Grid */}
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Crew Channels
            </h2>
            <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
              {6 + extraChannels.length} Channels
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card ring-2 ring-dark-primary/70 flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-10 h-10 rounded-xl bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center shrink-0">
                  <Icon name="tag" size={20} />
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-dark-on-surface">
                    #crew-lobby
                  </span>
                  <span className="font-body text-body-sm text-dark-secondary">
                    Active · 3 unread messages
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectZone('gaming')}
                className="px-gutter-md py-1 rounded-xl bg-dark-primary-container text-dark-on-primary-container font-label text-label-sm"
              >
                Open
              </button>
            </article>

            <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-10 h-10 rounded-xl bg-dark-tertiary-container text-dark-on-tertiary-container flex items-center justify-center shrink-0">
                  <Icon name="volume_up" size={20} />
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-dark-on-surface">
                    Scrim Voice Comms
                  </span>
                  <span className="font-mono text-mono-sm text-online tabular-nums">
                    4 / 6 Connected
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onStartMeeting}
                className="px-gutter-md py-1 rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-secondary hover:text-dark-on-surface"
              >
                Join
              </button>
            </article>

            <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-10 h-10 rounded-xl bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                  <Icon name="live_tv" size={20} />
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-dark-on-surface">
                    #vod-review-stage
                  </span>
                  <span className="font-mono text-mono-sm text-dark-secondary">
                    1080p · 60fps Replay
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('streams')}
                className="px-gutter-md py-1 rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
              >
                Watch
              </button>
            </article>

            <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-10 h-10 rounded-xl bg-dark-surface-container-lowest clay-inset text-dark-primary flex items-center justify-center shrink-0">
                  <Icon name="tactic" size={20} />
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-dark-on-surface">
                    #strategy-board
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Map callouts & loadouts
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectZone('design')}
                className="px-gutter-md py-1 rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
              >
                Open
              </button>
            </article>

            {extraChannels.map((ch) => (
              <article
                key={ch}
                className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
              >
                <div className="flex items-center gap-gutter-sm">
                  <span className="w-10 h-10 rounded-xl bg-dark-surface-container-lowest clay-inset text-dark-secondary flex items-center justify-center shrink-0">
                    <Icon name="tag" size={20} />
                  </span>
                  <div className="flex flex-col">
                    <span className="font-title text-title-md text-dark-on-surface">
                      {ch}
                    </span>
                    <span className="font-body text-body-sm text-dark-on-surface-variant">
                      New squad channel
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectZone('gaming')}
                  className="px-gutter-md py-1 rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                >
                  Open
                </button>
              </article>
            ))}
          </div>

          {/* Ready Check Banner */}
          <article className="p-gutter-md rounded-2xl bg-dark-surface-container-lowest clay-inset flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <span className="w-10 h-10 rounded-xl bg-dark-tertiary-container text-dark-on-tertiary-container flex items-center justify-center shrink-0">
                <Icon name="bolt" size={20} />
              </span>
              <div className="flex flex-col">
                <span className="font-title text-title-md text-dark-on-surface">
                  Ranked Squad Ready Check
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                  {readyChecked
                    ? '4 of 4 crew members locked in · Match starting now!'
                    : '3 of 4 crew members locked in · Starting in 4m'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReadyChecked((prev) => !prev)}
              className={`px-gutter-lg py-gutter-sm rounded-xl font-label text-label-md transition-all ${
                readyChecked
                  ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                  : 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
              }`}
            >
              {readyChecked ? 'Locked In' : 'Ready Up'}
            </button>
          </article>
        </section>
      </MotionMain>

      {/* 3. RIGHT SIDEBAR — CREW ROSTER */}
      <MotionAside
        aria-label="Crew roster and match record"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Crew Roster
            </h2>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill">
              <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
                4 Active
              </span>
            </span>
          </div>

          <ul className="flex flex-col gap-gutter-sm">
            <li className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <SafeImage
                  src={userAvatar || IMAGES.avatarTrishit}
                  alt="Trishit Karmakar"
                  fallbackText="TK"
                  className="w-9 h-9 rounded-full object-cover ring-2 ring-online"
                />
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Trishit Karmakar
                  </span>
                  <span className="font-body text-body-sm text-dark-primary">
                    Crew Captain
                  </span>
                </div>
              </div>
              <span className="w-2.5 h-2.5 rounded-full bg-online" aria-hidden="true" />
            </li>

            <li className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <SafeImage
                  src={IMAGES.avatarRiya}
                  alt="Riya Sharma"
                  fallbackText="RS"
                  className="w-9 h-9 rounded-full object-cover ring-2 ring-dark-secondary"
                />
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Riya Sharma
                  </span>
                  <span className="font-body text-body-sm text-dark-secondary">
                    Tactician
                  </span>
                </div>
              </div>
              <span className="w-2.5 h-2.5 rounded-full bg-online" aria-hidden="true" />
            </li>

            <li className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <SafeImage
                  src={IMAGES.avatarAarav}
                  alt="Aarav"
                  fallbackText="AA"
                  className="w-9 h-9 rounded-full object-cover ring-2 ring-dark-primary/50"
                />
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Aarav
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Entry Fragger
                  </span>
                </div>
              </div>
              <span className="w-2.5 h-2.5 rounded-full bg-online" aria-hidden="true" />
            </li>

            <li className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <div className="w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center font-label text-label-sm">
                  MN
                </div>
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Meera Nair
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Analyst
                  </span>
                </div>
              </div>
              <span className="w-2.5 h-2.5 rounded-full bg-online" aria-hidden="true" />
            </li>
          </ul>
        </div>

        {/* Crew Season Record */}
        <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <span className="font-label text-label-md text-dark-on-surface">
              Season Record
            </span>
            <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
              14W - 3L
            </span>
          </div>
          <span className="px-gutter-sm py-1 rounded-xl bg-dark-surface-container-lowest clay-inset font-mono text-mono-sm text-dark-secondary tabular-nums">
            82% Win
          </span>
        </div>
      </MotionAside>
    </>
  );
};
