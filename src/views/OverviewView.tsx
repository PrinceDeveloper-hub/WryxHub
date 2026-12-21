import React from 'react';
import { WorkspaceScreen, ZoneItem } from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { TopHeader } from '../components/TopHeader';

interface OverviewViewProps {
  userAvatar?: string;
  friendsCount: number;
  onlineFriendsCount: number;
  pendingRequestCount: number;
  unreadInboxCount: number;
  zones: ZoneItem[];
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
  friendsCount,
  onlineFriendsCount,
  pendingRequestCount,
  unreadInboxCount,
  zones,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onOpenCreateParty,
  onStartMeeting,
  onSelectZone,
  onNavigate,
}) => {
  const visibleZones = zones.slice(0, 4);
  const metrics = [
    {
      label: 'Friends',
      value: friendsCount,
      hint: `${onlineFriendsCount} online now`,
      icon: 'group',
      iconClass: 'text-online',
    },
    {
      label: 'Online Friends',
      value: onlineFriendsCount,
      hint: onlineFriendsCount > 0 ? 'Live presence' : 'No one online yet',
      icon: 'sensors',
      iconClass: 'text-dark-secondary',
    },
    {
      label: 'Friend Requests',
      value: pendingRequestCount,
      hint: pendingRequestCount > 0 ? 'Waiting for your response' : 'All caught up',
      icon: 'person_add',
      iconClass: 'text-dark-primary',
    },
    {
      label: 'Unread DMs',
      value: unreadInboxCount,
      hint: unreadInboxCount > 0 ? 'Open Inbox to reply' : 'Inbox is clear',
      icon: 'inbox',
      iconClass: 'text-dark-tertiary',
    },
  ];

  return (
    <>
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          searchPlaceholder="Search anything..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('party')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Workspace overview"
          className="flex-1 min-h-0 flex flex-col gap-gutter-md overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h1 className="font-headline text-headline-md text-dark-on-surface">
                Command Overview
              </h1>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Live counts from your real Convex workspace.
              </p>
            </div>
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => onNavigate('friends')}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-2 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors"
              >
                <Icon name="person_add" size={16} />
                <span className="font-label text-label-sm whitespace-nowrap">Find Friends</span>
              </button>
              <button
                type="button"
                onClick={onOpenCreateParty}
                className="inline-flex items-center gap-gutter-xs px-gutter-sm py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity"
              >
                <Icon name="add" size={16} />
                <span className="font-label text-label-sm whitespace-nowrap">New Party</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
            {metrics.map((metric) => (
              <article
                key={metric.label}
                className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-dark-on-surface-variant">
                    {metric.label}
                  </span>
                  <Icon name={metric.icon} size={18} className={metric.iconClass} />
                </div>
                <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                  {metric.value}
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                  {metric.hint}
                </span>
              </article>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">Your Zones</h2>
            {visibleZones.length === 0 ? (
              <p className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                No zones yet. Create a zone to organise your spaces.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                {visibleZones.map((zone) => (
                  <article
                    key={zone.id}
                    className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
                        <Icon name={zone.icon} size={18} />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <h3 className="font-title text-title-sm text-dark-on-surface truncate">
                          {zone.name}
                        </h3>
                        <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums truncate">
                          {zone.members?.filter((member) => member.online).length ?? 0} online Â·{' '}
                          {zone.messageCount} messages
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectZone(zone.id)}
                      className="px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-surface-container-highest transition-colors shrink-0"
                    >
                      <span className="font-label text-label-sm">Enter</span>
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">Next Steps</h2>
            {friendsCount === 0 ? (
              <div className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-sm text-dark-on-surface">
                    No friends yet â€” share your username or invite link to connect!
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Find people by @username or email, then message or call after they accept.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('friends')}
                  className="px-gutter-sm py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary shrink-0"
                >
                  <span className="font-label text-label-sm">Open Friends</span>
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-sm text-dark-on-surface">
                    {onlineFriendsCount > 0
                      ? `${onlineFriendsCount} friend${onlineFriendsCount === 1 ? '' : 's'} online`
                      : 'Friends are offline right now'}
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant">
                    Open Friends to message, call or add more people.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('friends')}
                  className="px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary shrink-0"
                >
                  <span className="font-label text-label-sm">Open Friends</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </MotionMain>

      <MotionAside
        aria-label="Live activity"
        className="h-full flex flex-col gap-gutter-sm overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-dark-on-surface">Squad Pulse</h2>
          <span className="px-gutter-xs py-1 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container">
            <span className="font-label text-label-sm">Live</span>
          </span>
        </div>
        <p className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
          {friendsCount === 0 && pendingRequestCount === 0
            ? 'No recent activity yet. Add a friend to start messaging and calling.'
            : `${pendingRequestCount} pending request${pendingRequestCount === 1 ? '' : 's'} Â· ${onlineFriendsCount} online`}
        </p>
        <div className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-dark-on-surface">Friends</span>
            <span className="font-body text-body-sm text-dark-tertiary tabular-nums">
              {friendsCount} total Â· {onlineFriendsCount} online
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('friends')}
            className="px-gutter-xs py-1 rounded-lg bg-dark-surface-container-lowest clay-inset font-mono text-mono-sm text-dark-secondary"
          >
            Open
          </button>
        </div>
      </MotionAside>
    </>
  );
};
