import React, { useState } from 'react';
import {
  ActiveStreamRelay,
  AdminUser,
  AuditLogEntry,
  ModerationReport,
  SafetyQueueItem,
  UserSettings,
  WorkspaceScreen,
  ZoneItem,
} from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { AdminStreamsScreen } from './AdminStreamsScreen';

interface AdminViewsProps {
  screen: 'admin-overview' | 'admin-users' | 'admin-moderation' | 'admin-streams';
  adminUsers: AdminUser[];
  safetyQueue: SafetyQueueItem[];
  modReports: ModerationReport[];
  auditLogs: AuditLogEntry[];
  relays: ActiveStreamRelay[];
  zones: ZoneItem[];
  settings: UserSettings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onResolveSafetyItem: (id: string, actionLabel: string) => void;
  onSaveUserRole: (userId: string, permissions: AdminUser['permissions'], role: AdminUser['role']) => void;
  onInviteAdmin: (name: string, handle: string) => void;
  onResolveModReport: (id: string, resolution: string) => void;
  onToggleZoneShield: (zoneId: string) => void;
  onUpdateSettings: (next: UserSettings) => void;
  onTerminateRelay: (relayId: string) => void;
  onOpenCreateZone: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

function downloadJsonReport(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminViews: React.FC<AdminViewsProps> = ({
  screen,
  adminUsers,
  safetyQueue,
  modReports,
  auditLogs,
  relays,
  zones,
  settings,
  searchQuery,
  onSearchChange,
  onResolveSafetyItem,
  onSaveUserRole,
  onInviteAdmin,
  onResolveModReport,
  onToggleZoneShield,
  onUpdateSettings,
  onTerminateRelay,
  onOpenCreateZone,
  onNavigate,
  onShowToast,
}) => {
  const [roleFilter, setRoleFilter] = useState<'all' | 'admins' | 'moderators' | 'creators'>('all');
  const [selectedUserId, setSelectedUserId] = useState<string>('u2');
  const [draftPerms, setDraftPerms] = useState<AdminUser['permissions'] | null>(null);
  const [draftRole, setDraftRole] = useState<AdminUser['role'] | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteHandle, setInviteHandle] = useState('');
  const [alertsCleared, setAlertsCleared] = useState(false);

  const activeUser =
    adminUsers.find((u) => u.id === selectedUserId) || adminUsers[1] || adminUsers[0];
  const currentPerms = draftPerms ?? activeUser?.permissions;
  const currentRole = draftRole ?? activeUser?.role;

  const selectUserForInspect = (user: AdminUser) => {
    setSelectedUserId(user.id);
    setDraftPerms({ ...user.permissions });
    setDraftRole(user.role);
  };

  const openSafetyCount = safetyQueue.length + modReports.filter((r) => !r.resolved).length + 3;
  const displayQueueBadge = alertsCleared ? 0 : openSafetyCount;

  // 1. ADMIN OVERVIEW
  if (screen === 'admin-overview') {
    const filteredQueue = safetyQueue.filter(
      (q) =>
        !searchQuery.trim() ||
        q.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.description.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
      <>
        <MotionMain key="admin-overview-main" className="flex flex-col gap-gutter-md min-w-0">
          <header className="rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="relative flex-1 min-w-[200px] max-w-xl">
              <Icon
                name="search"
                size={20}
                className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search users, zones, or audit logs..."
                aria-label="Search admin console"
                className="w-full pl-10 pr-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50"
              />
            </div>

            <div className="flex items-center gap-gutter-sm shrink-0">
              <div className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container clay-pill">
                <span className="w-2 h-2 rounded-full bg-online" aria-hidden="true" />
                <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
                  99.98% Uptime
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAlertsCleared(true);
                  onShowToast('System alerts acknowledged.');
                }}
                aria-label={`System alerts, ${displayQueueBadge} unread`}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary"
              >
                <Icon name="notifications" size={20} />
                {displayQueueBadge > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-dark-error-container text-dark-on-error-container flex items-center justify-center tabular-nums">
                    <span className="font-label text-label-sm">{displayQueueBadge}</span>
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadJsonReport('wryxhub-platform-report.json', {
                    generatedAt: new Date().toISOString(),
                    uptime: '99.98%',
                    activeRelays: relays.filter((r) => r.active).length,
                    totalUsers: 14820,
                    zonesCount: zones.length,
                    auditLogs,
                  });
                  onShowToast('Platform telemetry report downloaded.');
                }}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-navy-action text-on-navy-action clay-btn-teal hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <Icon name="download" size={18} />
                <span className="font-label text-label-lg whitespace-nowrap">Export Report</span>
              </button>
            </div>
          </header>

          <section
            aria-label="Platform telemetry and recent actions"
            className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
          >
            <div className="flex items-center justify-between gap-gutter-md">
              <div>
                <h1 className="font-headline text-headline-lg text-dark-on-surface">
                  Platform Control Center
                </h1>
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  Global health across WryxHub voice relays, 60fps stream clusters, and community moderation.
                </p>
              </div>
            </div>

            {/* 4 Admin KPI Cards */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-gutter-md">
              <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Total Members
                </span>
                <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                  14,820
                </span>
                <span className="font-body text-body-sm text-dark-tertiary tabular-nums">
                  +412 this week
                </span>
              </article>
              <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Active Calls
                </span>
                <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                  312
                </span>
                <span className="font-body text-body-sm text-dark-secondary tabular-nums">
                  1,140 in voice
                </span>
              </article>
              <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Live 60fps Streams
                </span>
                <span className="font-headline text-headline-lg text-dark-on-surface tabular-nums">
                  {relays.filter((r) => r.active).length + 46}
                </span>
                <span className="font-body text-body-sm text-dark-primary tabular-nums">
                  14.2 Gbps egress
                </span>
              </article>
              <article
                onClick={() => onNavigate('admin-moderation')}
                className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs cursor-pointer hover:ring-1 hover:ring-dark-error/60 transition-all"
              >
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Mod Queue
                </span>
                <span className="font-headline text-headline-lg text-dark-error tabular-nums">
                  {openSafetyCount}
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  3 high priority
                </span>
              </article>
            </div>

            {/* Regional Relay Clusters */}
            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Relay Clusters
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-md text-dark-on-surface">
                      US-East-1
                    </span>
                    <span className="font-mono text-mono-sm text-online tabular-nums">12 ms</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-dark-surface-container-lowest clay-inset overflow-hidden">
                    <div className="w-2/5 h-full rounded-full bg-dark-tertiary-container" />
                  </div>
                  <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                    42% CPU · 184 rooms
                  </span>
                </article>

                <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-md text-dark-on-surface">
                      EU-West-2
                    </span>
                    <span className="font-mono text-mono-sm text-online tabular-nums">18 ms</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-dark-surface-container-lowest clay-inset overflow-hidden">
                    <div className="w-3/5 h-full rounded-full bg-dark-secondary-container" />
                  </div>
                  <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                    58% CPU · 92 rooms
                  </span>
                </article>

                <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-title text-title-md text-dark-on-surface">
                      AP-South-1
                    </span>
                    <span className="font-mono text-mono-sm text-online tabular-nums">14 ms</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-dark-surface-container-lowest clay-inset overflow-hidden">
                    <div className="w-1/3 h-full rounded-full bg-dark-primary-container" />
                  </div>
                  <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                    34% CPU · 36 rooms
                  </span>
                </article>
              </div>
            </div>

            {/* Recent Admin Actions Table */}
            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Recent Admin Activity
              </h2>
              <div className="rounded-2xl bg-dark-surface-container clay-card overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-dark-outline-variant/50 bg-dark-surface-container-high/60">
                      <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                        Actor
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                        Action
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                        Target
                      </th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant text-right">
                        Time
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dark-outline-variant/30">
                    <tr>
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md text-dark-on-surface">
                        System
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-dark-secondary">
                        Promoted Moderator
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface-variant">
                        Gaming
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-dark-on-surface-variant text-right tabular-nums">
                        4m ago
                      </td>
                    </tr>
                    <tr>
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md text-dark-on-surface">
                        Auto-Mod Shield
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-dark-error">
                        Blocked Raid Link
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface-variant">
                        #general-chat
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-dark-on-surface-variant text-right tabular-nums">
                        19m ago
                      </td>
                    </tr>
                    <tr>
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md text-dark-on-surface">
                        System
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-dark-tertiary">
                        Increased Bitrate
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface-variant">
                        Gaming Zone · 128kbps
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-dark-on-surface-variant text-right tabular-nums">
                        1h ago
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </MotionMain>

        {/* RIGHT SIDEBAR — FLAGGED QUEUE & STORAGE */}
        <MotionAside
          key="admin-overview-aside"
          aria-label="Flagged queue and storage quota"
          className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Safety Queue
              </h2>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-error-container text-dark-on-error-container tabular-nums">
                <span className="font-label text-label-sm">{openSafetyCount} Open</span>
              </span>
            </div>

            <ul className="flex flex-col gap-gutter-sm">
              {filteredQueue.length === 0 ? (
                <li className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card text-center">
                  <Icon name="verified_user" size={24} className="text-online mx-auto mb-1" />
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    Safety queue cleared!
                  </p>
                </li>
              ) : (
                filteredQueue.map((item) => (
                  <li
                    key={item.id}
                    className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <span
                        className={`font-label text-label-md ${
                          item.kind === 'report' ? 'text-dark-error' : 'text-dark-secondary'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums shrink-0">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-dark-on-surface-variant">
                      {item.description}
                    </p>
                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        onClick={() => onResolveSafetyItem(item.id, item.primaryLabel)}
                        className={`flex-1 py-1 rounded-lg font-label text-label-sm ${
                          item.kind === 'report'
                            ? 'bg-dark-error-container text-dark-on-error-container'
                            : 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                        }`}
                      >
                        {item.primaryLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveSafetyItem(item.id, item.secondaryLabel)}
                        className="flex-1 py-1 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface font-label text-label-sm"
                      >
                        {item.secondaryLabel}
                      </button>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>

          {/* VOD Storage Quota */}
          <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-dark-on-surface">
                Replay Vault Storage
              </span>
              <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                1.8 / 4.0 TB
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-dark-surface-container-lowest clay-inset overflow-hidden">
              <div className="w-5/12 h-full rounded-full bg-gradient-to-r from-dark-primary-container to-dark-secondary-container" />
            </div>
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              30-day auto-archive policy active
            </span>
          </div>
        </MotionAside>
      </>
    );
  }

  // 2. ADMIN USERS & ROLES
  if (screen === 'admin-users') {
    const filteredUsers = adminUsers.filter((u) => {
      const matchesTab =
        roleFilter === 'all' ||
        (roleFilter === 'admins' && u.role === 'Super Admin') ||
        (roleFilter === 'moderators' && u.role === 'Moderator') ||
        (roleFilter === 'creators' && u.role === 'Creator');
      const matchesSearch =
        !searchQuery.trim() ||
        u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.handle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.role.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesTab && matchesSearch;
    });

    return (
      <>
        <MotionMain key="admin-users-main" className="flex flex-col gap-gutter-md min-w-0">
          <header className="rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="relative flex-1 min-w-[200px] max-w-xl">
              <Icon
                name="search"
                size={20}
                className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search members by name, @handle, or role..."
                aria-label="Search members"
                className="w-full pl-10 pr-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50"
              />
            </div>
            <div className="flex items-center gap-gutter-sm shrink-0">
              <button
                type="button"
                onClick={() => {
                  setAlertsCleared(true);
                  onShowToast('System alerts acknowledged.');
                }}
                aria-label={`System alerts, ${displayQueueBadge} unread`}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary"
              >
                <Icon name="notifications" size={20} />
                {displayQueueBadge > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-dark-error-container text-dark-on-error-container flex items-center justify-center tabular-nums">
                    <span className="font-label text-label-sm">{displayQueueBadge}</span>
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setInviteOpen((prev) => !prev)}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-navy-action text-on-navy-action clay-btn-teal hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <Icon name="person_add" size={18} />
                <span className="font-label text-label-lg whitespace-nowrap">Invite Admin</span>
              </button>
            </div>
          </header>

          {inviteOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inviteName.trim()) return;
                onInviteAdmin(
                  inviteName.trim(),
                  inviteHandle.trim() || `@${inviteName.trim().toLowerCase().replace(/\s+/g, '_')}`
                );
                setInviteName('');
                setInviteHandle('');
                setInviteOpen(false);
              }}
              className="rounded-2xl bg-dark-surface-container clay-card p-gutter-md flex flex-wrap items-center gap-gutter-sm"
            >
              <input
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Member name (e.g. Kabir Sen)"
                className="flex-1 min-w-[160px] px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50"
              />
              <input
                type="text"
                value={inviteHandle}
                onChange={(e) => setInviteHandle(e.target.value)}
                placeholder="@handle"
                className="w-40 px-gutter-md py-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-sm text-dark-secondary placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50"
              />
              <button
                type="submit"
                className="px-gutter-md py-gutter-xs rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md whitespace-nowrap"
              >
                Send Invite
              </button>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="px-gutter-sm py-gutter-xs rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-md text-dark-on-surface-variant"
              >
                Cancel
              </button>
            </form>
          )}

          <section
            aria-label="Member directory and roles"
            className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <h1 className="font-headline text-headline-lg text-dark-on-surface">
                Users &amp; Roles
              </h1>
              <div className="flex items-center gap-gutter-xs flex-wrap">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'admins', label: 'Admins' },
                    { id: 'moderators', label: 'Moderators' },
                    { id: 'creators', label: 'Creators' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRoleFilter(tab.id)}
                    className={`px-gutter-md py-1.5 rounded-full whitespace-nowrap shrink-0 transition-colors ${
                      roleFilter === tab.id
                        ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                        : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                    }`}
                  >
                    <span className="font-label text-label-md">{tab.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Members Data Table */}
            <div className="rounded-2xl bg-dark-surface-container clay-card overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-dark-outline-variant/50 bg-dark-surface-container-high/60">
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Member
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Role
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Zones
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Status
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-outline-variant/30">
                  {filteredUsers.map((user) => {
                    const isSelected = activeUser?.id === user.id;
                    const roleBadgeClass =
                      user.role === 'Super Admin'
                        ? 'bg-dark-primary-container text-dark-on-primary-container'
                        : user.role === 'Moderator'
                        ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                        : user.role === 'Creator'
                        ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                        : 'bg-dark-surface-container-highest text-dark-on-surface';

                    return (
                      <tr
                        key={user.id}
                        onClick={() => selectUserForInspect(user)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-dark-surface-container-high/35' : 'hover:bg-dark-surface-container-high/20'
                        }`}
                      >
                        <td className="px-gutter-md py-gutter-sm">
                          <div className="flex items-center gap-gutter-sm">
                            {user.avatar ? (
                              <SafeImage
                                src={user.avatar}
                                alt={user.name}
                                fallbackText={user.name.slice(0, 2).toUpperCase()}
                                className={`w-9 h-9 rounded-full object-cover ${
                                  isSelected ? 'ring-2 ring-dark-secondary' : ''
                                }`}
                              />
                            ) : (
                              <div
                                className={`w-9 h-9 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center font-label text-label-sm ${
                                  isSelected ? 'ring-2 ring-dark-secondary' : ''
                                }`}
                              >
                                {user.initials || user.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="flex flex-col">
                              <span className="font-label text-label-md text-dark-on-surface">
                                {user.name}
                              </span>
                              <span className="font-mono text-mono-sm text-dark-on-surface-variant">
                                {user.handle}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <span
                            className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${roleBadgeClass}`}
                          >
                            {user.role}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-dark-on-surface tabular-nums">
                          {user.zonesCount}
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-label text-label-sm text-online">
                          {user.status}
                        </td>
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              selectUserForInspect(user);
                            }}
                            className={`px-gutter-sm py-1 rounded-lg font-label text-label-sm ${
                              isSelected
                                ? 'bg-dark-primary-container text-dark-on-primary-container'
                                : 'bg-dark-surface-container-high clay-pill text-dark-secondary'
                            }`}
                          >
                            {isSelected ? 'Inspect' : 'Manage'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </MotionMain>

        {/* RIGHT SIDEBAR — MEMBER ROLE INSPECTOR */}
        <MotionAside
          key="admin-users-aside"
          aria-label="Selected member permissions"
          className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          {activeUser && currentPerms && (
            <>
              <div className="flex flex-col gap-gutter-lg">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-headline-md text-dark-on-surface">
                    Role Inspector
                  </h2>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container">
                    <span className="font-label text-label-sm">{currentRole}</span>
                  </span>
                </div>

                <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center gap-gutter-sm">
                  {activeUser.avatar ? (
                    <SafeImage
                      src={activeUser.avatar}
                      alt={activeUser.name}
                      fallbackText={activeUser.name.slice(0, 2).toUpperCase()}
                      className="w-12 h-12 rounded-full object-cover ring-2 ring-dark-secondary"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center ring-2 ring-dark-secondary font-headline text-title-md">
                      {activeUser.initials || activeUser.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md text-dark-on-surface truncate">
                      {activeUser.name}
                    </span>
                    <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                      {activeUser.handle} · {activeUser.zonesCount} Zones
                    </span>
                  </div>
                </article>

                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                    Assigned Role
                  </span>
                  <div className="grid grid-cols-2 gap-gutter-xs">
                    {(['Super Admin', 'Moderator', 'Creator', 'Member'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setDraftRole(r)}
                        className={`py-1.5 px-gutter-sm rounded-xl font-label text-label-sm transition-colors ${
                          currentRole === r
                            ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                            : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-sm">
                  <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                    Permissions
                  </span>
                  <label className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between cursor-pointer">
                    <span className="font-body text-body-md text-dark-on-surface">
                      Manage Live Streams
                    </span>
                    <input
                      type="checkbox"
                      checked={currentPerms.manageLiveStreams}
                      onChange={(e) =>
                        setDraftPerms({
                          ...currentPerms,
                          manageLiveStreams: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded bg-dark-surface-container-lowest border-dark-outline-variant text-dark-primary-container"
                    />
                  </label>
                  <label className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between cursor-pointer">
                    <span className="font-body text-body-md text-dark-on-surface">
                      Timeout &amp; Mute Users
                    </span>
                    <input
                      type="checkbox"
                      checked={currentPerms.timeoutMuteUsers}
                      onChange={(e) =>
                        setDraftPerms({
                          ...currentPerms,
                          timeoutMuteUsers: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded bg-dark-surface-container-lowest border-dark-outline-variant text-dark-primary-container"
                    />
                  </label>
                  <label className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between cursor-pointer">
                    <span className="font-body text-body-md text-dark-on-surface">
                      Approve New Zones
                    </span>
                    <input
                      type="checkbox"
                      checked={currentPerms.approveNewZones}
                      onChange={(e) =>
                        setDraftPerms({
                          ...currentPerms,
                          approveNewZones: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded bg-dark-surface-container-lowest border-dark-outline-variant text-dark-primary-container"
                    />
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSaveUserRole(activeUser.id, currentPerms, currentRole || activeUser.role);
                  setDraftPerms(null);
                  setDraftRole(null);
                }}
                className="w-full py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity"
              >
                <span className="font-label text-label-lg">Save Role Changes</span>
              </button>
            </>
          )}
        </MotionAside>
      </>
    );
  }

  // 4. ADMIN STREAMS
  if (screen === 'admin-streams') {
    return (
      <AdminStreamsScreen
        onNavigate={(screen) => onNavigate(screen as WorkspaceScreen)}
        onShowToast={onShowToast}
      />
    );
  }

  // 5. AUTH OVERVIEW
  if (screen === 'admin-moderation') {
    const visibleZones = zones
      .filter((z) => z.id === 'gaming' || z.id === 'general' || z.name.toLowerCase().includes(searchQuery.toLowerCase()))
      .slice(0, 4);

    const visibleReports = modReports.filter(
      (r) =>
        !searchQuery.trim() ||
        r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.meta.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
      <>
        <MotionMain key="admin-mod-main" className="flex flex-col gap-gutter-md min-w-0">
          <header className="rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="relative flex-1 min-w-[200px] max-w-xl">
              <Icon
                name="search"
                size={20}
                className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search zones or flagged reports..."
                aria-label="Search zones or reports"
                className="w-full pl-10 pr-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50"
              />
            </div>
            <div className="flex items-center gap-gutter-sm shrink-0">
              <button
                type="button"
                onClick={onOpenCreateZone}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-navy-action text-on-navy-action clay-btn-teal hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <Icon name="add_circle" size={18} />
                <span className="font-label text-label-lg whitespace-nowrap">Create Zone</span>
              </button>
            </div>
          </header>

          <section
            aria-label="Zone limits and moderation queue"
            className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
          >
            <h1 className="font-headline text-headline-lg text-dark-on-surface">
              Zones &amp; Moderation
            </h1>

            {/* Zone Limits Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {visibleZones.map((zone) => {
                const shieldOn = zone.shieldOn !== false;
                return (
                  <article
                    key={zone.id}
                    className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                  >
                    <div>
                      <span className="font-title text-title-md text-dark-on-surface block">
                        {zone.name} Zone
                      </span>
                      <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                        {zone.id === 'gaming'
                          ? '5,420 members · 1080p 60fps'
                          : zone.id === 'general'
                          ? '14,820 members · 128kbps'
                          : `${zone.onlineMembers} online · ${zone.bitrate || '128kbps'}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleZoneShield(zone.id)}
                      className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                        shieldOn
                          ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                          : 'bg-dark-error-container text-dark-on-error-container'
                      }`}
                    >
                      {shieldOn ? 'Shield On' : 'Shield Off'}
                    </button>
                  </article>
                );
              })}
            </div>

            {/* Moderation Reports */}
            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Reported Content
              </h2>
              {visibleReports.map((report) => (
                <article
                  key={report.id}
                  className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-wrap items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col">
                    <span className="font-title text-title-md text-dark-on-surface">
                      {report.title}
                    </span>
                    <span className="font-body text-body-sm text-dark-on-surface-variant">
                      {report.resolved ? `Resolved: ${report.resolved}` : report.meta}
                    </span>
                  </div>
                  {report.resolved ? (
                    <span className="px-gutter-md py-1 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                      {report.resolved}
                    </span>
                  ) : (
                    <div className="flex items-center gap-gutter-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => onResolveModReport(report.id, report.primaryLabel)}
                        className={`px-gutter-md py-1.5 rounded-xl font-label text-label-md whitespace-nowrap ${
                          report.primaryVariant === 'danger'
                            ? 'bg-dark-error-container text-dark-on-error-container'
                            : 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                        }`}
                      >
                        {report.primaryLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => onResolveModReport(report.id, report.secondaryLabel)}
                        className="px-gutter-md py-1.5 rounded-xl bg-dark-surface-container-high clay-pill font-label text-label-md text-dark-on-surface whitespace-nowrap"
                      >
                        {report.secondaryLabel}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </MotionMain>

        {/* RIGHT SIDEBAR — AUTO-MOD RULESET */}
        <MotionAside
          key="admin-mod-aside"
          aria-label="Auto-moderation ruleset"
          className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Auto-Mod Shield
              </h2>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                Active
              </span>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <label className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between cursor-pointer">
                <span className="font-body text-body-md text-dark-on-surface">
                  Anti-Raid Lockdown
                </span>
                <input
                  type="checkbox"
                  checked={settings.antiRaidLockdown}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, antiRaidLockdown: e.target.checked })
                  }
                  className="w-4 h-4 rounded bg-dark-surface-container-lowest border-dark-outline-variant text-dark-primary-container"
                />
              </label>
              <label className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between cursor-pointer">
                <span className="font-body text-body-md text-dark-on-surface">
                  Phishing Link Scanner
                </span>
                <input
                  type="checkbox"
                  checked={settings.phishingScanner}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, phishingScanner: e.target.checked })
                  }
                  className="w-4 h-4 rounded bg-dark-surface-container-lowest border-dark-outline-variant text-dark-primary-container"
                />
              </label>
              <label className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-center justify-between cursor-pointer">
                <span className="font-body text-body-md text-dark-on-surface">
                  Chat Slow Mode (5s)
                </span>
                <input
                  type="checkbox"
                  checked={settings.chatSlowMode}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, chatSlowMode: e.target.checked })
                  }
                  className="w-4 h-4 rounded bg-dark-surface-container-lowest border-dark-outline-variant text-dark-primary-container"
                />
              </label>
            </div>
          </div>

          <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">
              24h Shield Blocks
            </span>
            <span className="font-headline text-headline-lg text-dark-tertiary tabular-nums">
              124
            </span>
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              Zero false-positive appeals today
            </span>
          </div>
        </MotionAside>
      </>
    );
  }

  // 4. ADMIN STREAMS & AUDIT LOGS
  const filteredLogs = auditLogs.filter(
    (log) =>
      !searchQuery.trim() ||
      log.actor.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.event.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.region.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <MotionMain key="admin-streams-main" className="flex flex-col gap-gutter-md min-w-0">
        <header className="rounded-2xl bg-dark-surface-container-low clay-panel px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="relative flex-1 min-w-[200px] max-w-xl">
            <Icon
              name="search"
              size={20}
              className="text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter active streams or audit events..."
              aria-label="Filter streams or audit events"
              className="w-full pl-10 pr-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/50"
            />
          </div>
          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => {
                downloadJsonReport('wryxhub-audit-logs.json', {
                  exportedAt: new Date().toISOString(),
                  relays,
                  auditLogs: filteredLogs,
                });
                onShowToast('Audit logs exported to JSON.');
              }}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-navy-action text-on-navy-action clay-btn-teal hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <Icon name="download" size={18} />
              <span className="font-label text-label-lg whitespace-nowrap">Export Logs</span>
            </button>
          </div>
        </header>

        <section
          aria-label="Active stream relays and audit logs"
          className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          <h1 className="font-headline text-headline-lg text-dark-on-surface">
            Streams &amp; Audit Logs
          </h1>

          {/* Active Live Stream Relays */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {relays.map((relay) => (
              <article
                key={relay.id}
                className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
              >
                <div className="min-w-0">
                  <span className="font-title text-title-md text-dark-on-surface block truncate">
                    {relay.title}
                  </span>
                  <span className="font-mono text-mono-sm text-dark-secondary tabular-nums block truncate">
                    {relay.active ? relay.specs : `${relay.host} · Stream Terminated`}
                  </span>
                </div>
                {relay.id === 'sr1' ? (
                  <button
                    type="button"
                    disabled={!relay.active}
                    onClick={() => onTerminateRelay(relay.id)}
                    className={`px-gutter-sm py-1 rounded-lg font-label text-label-sm shrink-0 ${
                      relay.active
                        ? 'bg-dark-error-container text-dark-on-error-container hover:opacity-90'
                        : 'bg-dark-surface-container-highest text-dark-on-surface-variant opacity-60'
                    }`}
                  >
                    {relay.active ? 'Terminate' : 'Stopped'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('streams')}
                    className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface shrink-0 hover:text-dark-secondary"
                  >
                    Inspect
                  </button>
                )}
              </article>
            ))}
          </div>

          {/* System Audit Log Table */}
          <div className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              System Audit Log
            </h2>
            <div className="rounded-2xl bg-dark-surface-container clay-card overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-dark-outline-variant/50 bg-dark-surface-container-high/60">
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Timestamp
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Actor
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Event
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant text-right">
                      Region
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-outline-variant/30">
                  {filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-dark-secondary tabular-nums">
                        {log.timestamp}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md text-dark-on-surface">
                        {log.actor}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-dark-on-surface-variant">
                        {log.event}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-dark-on-surface-variant text-right">
                        {log.region}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </MotionMain>

      {/* RIGHT SIDEBAR — BANDWIDTH & TRANSCODING */}
      <MotionAside
        key="admin-streams-aside"
        aria-label="Bandwidth and transcoding telemetry"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Stream Telemetry
            </h2>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
              Healthy
            </span>
          </div>

          <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-dark-on-surface-variant">
                Total Egress
              </span>
              <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                14.2 Gbps
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-dark-on-surface-variant">
                CDN Cache Hit
              </span>
              <span className="font-mono text-mono-sm text-online tabular-nums">
                98.4%
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-dark-on-surface-variant">
                VOD Retention
              </span>
              <span className="font-mono text-mono-sm text-dark-primary tabular-nums">
                30 Days
              </span>
            </div>
          </article>
        </div>

        <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">
            NVENC Transcode Pool
          </span>
          <span className="font-headline text-headline-lg text-dark-secondary tabular-nums">
            {46 + relays.filter((r) => r.active).length} / 128
          </span>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            60fps hardware encoders active
          </span>
        </div>
      </MotionAside>
    </>
  );
};
