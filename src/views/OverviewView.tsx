import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { silk } from '@/lib/motion';
import {
  FriendActionResult,
  FriendProfile,
  FriendRequestView,
  WorkspaceScreen,
  ZoneItem,
} from '../types';
import { resolvePresence } from '../utils/username';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { TopHeader } from '../components/TopHeader';
import { UserAvatar } from '../components/UserAvatar';

interface OverviewViewProps {
  userAvatar?: string;
  friendsCount: number;
  onlineFriendsCount: number;
  pendingRequestCount: number;
  incomingRequests?: FriendRequestView[];
  suggestions?: FriendProfile[];
  backendEnabled?: boolean;
  onSendFriendRequest?: (input: {
    identifier?: string;
    targetUserId?: string;
  }) => Promise<FriendActionResult>;
  onRespondRequest?: (
    requestId: string,
    action: 'accept' | 'decline'
  ) => Promise<FriendActionResult>;
  unreadInboxCount: number;
  zones: ZoneItem[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onOpenCreateParty?: () => void;
  onStartMeeting?: () => void;
  onSelectZone: (zoneId: string) => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  friendsCount,
  onlineFriendsCount,
  pendingRequestCount,
  incomingRequests = [],
  suggestions = [],
  backendEnabled = false,
  onSendFriendRequest,
  onRespondRequest,
  unreadInboxCount,
  zones,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onSelectZone,
  onNavigate,
  onShowToast,
}) => {
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [handledIds, setHandledIds] = useState<Record<string, true>>({});
  const [highlightRequests, setHighlightRequests] = useState(false);
  const [findOpen, setFindOpen] = useState(false);

  const requestsSectionRef = useRef<HTMLDivElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const visibleRequests = useMemo(
    () => incomingRequests.filter((request) => !handledIds[request.id]),
    [incomingRequests, handledIds]
  );

  // Sync handledIds when requests are removed upstream by the backend.
  useEffect(() => {
    const liveIds = new Set(incomingRequests.map((r) => r.id));
    setHandledIds((prev) => {
      let changed = false;
      const next: Record<string, true> = {};
      for (const id of Object.keys(prev)) {
        if (liveIds.has(id)) next[id] = true;
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [incomingRequests]);

  const effectivePendingCount =
    incomingRequests.length > 0 ? visibleRequests.length : pendingRequestCount;

  const focusFriendRequests = () => {
    requestsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightRequests(true);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightRequests(false);
      highlightTimerRef.current = null;
    }, 1600);
  };

  const handleRespond = async (requestId: string, action: 'accept' | 'decline') => {
    if (!onRespondRequest) {
      onShowToast('Live friend requests require cloud sync.');
      return;
    }
    setBusyRequestId(requestId);
    // Remove optimistically so the list updates immediately in place.
    setHandledIds((prev) => ({ ...prev, [requestId]: true }));
    try {
      const result = await onRespondRequest(requestId, action);
      onShowToast(result.message);
      if (result.status === 'error') {
        setHandledIds((prev) => {
          const next = { ...prev };
          delete next[requestId];
          return next;
        });
      }
    } catch {
      setHandledIds((prev) => {
        const next = { ...prev };
        delete next[requestId];
        return next;
      });
      onShowToast('Could not update friend request. Please try again.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const visibleZones = zones.slice(0, 4);
  const metrics = [
    {
      label: 'Friends',
      value: friendsCount,
      hint: `${onlineFriendsCount} online now`,
      icon: 'group',
      iconClass: 'text-[var(--status-online)]',
      onClick: undefined as (() => void) | undefined,
    },
    {
      label: 'Online Friends',
      value: onlineFriendsCount,
      hint: onlineFriendsCount > 0 ? 'Live presence' : 'No one online yet',
      icon: 'sensors',
      iconClass: 'text-[#0891B2] dark:text-[#45C9ED]',
      onClick: undefined as (() => void) | undefined,
    },
    {
      label: 'Friend Requests',
      value: effectivePendingCount,
      hint: effectivePendingCount > 0 ? 'Waiting for your response' : 'All caught up',
      icon: 'person_add',
      iconClass: 'text-[var(--accent-cobalt)]',
      onClick: focusFriendRequests,
    },
    {
      label: 'Unread DMs',
      value: unreadInboxCount,
      hint: unreadInboxCount > 0 ? 'Open Inbox to reply' : 'Inbox is clear',
      icon: 'mail',
      iconClass: 'text-[#65A30D] dark:text-[#B5F45C]',
      onClick: undefined as (() => void) | undefined,
    },
  ];

  return (
    <>
      <MotionMain className="h-full flex flex-col gap-gutter-sm lg:gap-gutter-md min-w-0 overflow-hidden">
        <TopHeader
          searchPlaceholder="Search anything..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={focusFriendRequests}
        />

        <div
          aria-label="Workspace overview"
          className="flex-1 min-h-0 flex flex-col gap-gutter-md overflow-y-auto pr-0.5"
        >
          {/* Section 1 — Command Overview Card */}
          <section className="rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs p-6 flex flex-col gap-5 transition-colors duration-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-headline text-headline-md font-bold text-[var(--ink)]">
                  Command Overview
                </h1>
                <p className="font-body text-body-sm text-[var(--ink-3)] mt-0.5">
                  Live counts from your WryxHub workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFindOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
              >
                <Icon name="person_add" size={16} />
                <span className="font-label text-label-sm whitespace-nowrap">+ Find Friends</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {metrics.map((metric) =>
                metric.onClick ? (
                  <button
                    key={metric.label}
                    type="button"
                    onClick={metric.onClick}
                    className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] hover:bg-[var(--surface-hover)] flex flex-col gap-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-label text-label-md text-[var(--ink-3)]">
                        {metric.label}
                      </span>
                      <Icon name={metric.icon} size={18} className={metric.iconClass} />
                    </div>
                    <span className="font-headline text-2xl font-bold text-[var(--ink)] tabular-nums leading-tight">
                      {metric.value}
                    </span>
                    <span className="font-body text-body-sm text-[var(--ink-3)] tabular-nums">
                      {metric.hint}
                    </span>
                  </button>
                ) : (
                  <article
                    key={metric.label}
                    className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] hover:bg-[var(--surface-hover)] flex flex-col gap-1.5 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-label text-label-md text-[var(--ink-3)]">
                        {metric.label}
                      </span>
                      <Icon name={metric.icon} size={18} className={metric.iconClass} />
                    </div>
                    <span className="font-headline text-2xl font-bold text-[var(--ink)] tabular-nums leading-tight">
                      {metric.value}
                    </span>
                    <span className="font-body text-body-sm text-[var(--ink-3)] tabular-nums">
                      {metric.hint}
                    </span>
                  </article>
                )
              )}
            </div>
          </section>

          {/* Section 2 — Friend Requests Card */}
          <section
            ref={requestsSectionRef}
            id="overview-friend-requests"
            className={`rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs p-6 flex flex-col gap-4 transition-all duration-300 ${
              highlightRequests ? 'ring-2 ring-[var(--accent-cobalt)]' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-headline-sm font-bold text-[var(--ink)]">
                  Friend Requests
                </h2>
                {visibleRequests.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-text)] font-mono text-mono-sm tabular-nums">
                    {visibleRequests.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFindOpen(true)}
                className="font-label text-label-sm font-medium text-[var(--accent-cobalt)] hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
              >
                + Add by handle
              </button>
            </div>

            {visibleRequests.length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                <p className="font-body text-body-sm text-[var(--ink-3)]">
                  No pending friend requests right now — share your handle or click Find Friends to
                  connect!
                </p>
                <button
                  type="button"
                  onClick={() => setFindOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-[#161C24] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-50 hover:bg-slate-100 dark:hover:bg-[#1E2631] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
                >
                  <Icon name="person_add" size={14} />
                  <span className="font-label text-label-sm font-medium whitespace-nowrap">
                    Find Friends
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {visibleRequests.map((request) => {
                  const isBusy = busyRequestId === request.id;
                  return (
                    <article
                      key={request.id}
                      className="p-3.5 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] hover:bg-[var(--surface-hover)] flex flex-wrap items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <UserAvatar
                          userId={request.user.id}
                          name={request.user.name}
                          avatarUrl={request.user.avatarUrl ?? undefined}
                          avatarUpdatedAt={request.user.avatarUpdatedAt}
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-title-sm font-semibold text-[var(--ink)] truncate">
                            {request.user.name}
                          </span>
                          <span className="font-body text-body-sm text-[var(--ink-3)] truncate">
                            @{request.user.username}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRespond(request.id, 'accept')}
                          className="px-3.5 py-1.5 rounded-full bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold transition-colors disabled:opacity-60 font-label text-label-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
                        >
                          {isBusy ? 'Saving…' : 'Accept'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRespond(request.id, 'decline')}
                          className="px-3.5 py-1.5 rounded-full bg-[var(--surface-solid)] border border-[var(--line-strong)] text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors disabled:opacity-60 font-label text-label-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
                        >
                          Decline
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 3 — Your Zones Card */}
          <section className="rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs p-6 flex flex-col gap-4 transition-colors duration-200">
            <h2 className="font-headline text-headline-sm font-bold text-[var(--ink)]">
              Your Zones
            </h2>
            {visibleZones.length === 0 ? (
              <p className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] font-body text-body-sm text-[var(--ink-3)]">
                No zones yet. Create a zone to organise your spaces.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleZones.map((zone) => (
                  <article
                    key={zone.id}
                    className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] hover:bg-[var(--surface-hover)] flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] flex items-center justify-center shrink-0">
                        <Icon
                          name={zone.id === 'general' ? 'chat' : zone.icon}
                          size={18}
                        />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <h3 className="font-title text-title-sm font-semibold text-[var(--ink)] truncate">
                          {zone.name}
                        </h3>
                        <span className="font-body text-body-sm text-[var(--ink-3)] tabular-nums truncate">
                          {zone.members?.filter((member) => member.online).length ?? 0} online •{' '}
                          {zone.messageCount} messages
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectZone(zone.id)}
                      className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#161C24] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-50 hover:bg-slate-100 dark:hover:bg-[#1E2631] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
                    >
                      <span className="font-label text-label-sm font-medium">Enter</span>
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Section 4 — Next Steps Card */}
          <section className="rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs p-6 flex flex-col gap-4 transition-colors duration-200">
            <h2 className="font-headline text-headline-sm font-bold text-[var(--ink)]">
              Next Steps
            </h2>
            {friendsCount === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col min-w-0 gap-0.5">
                  <span className="font-title text-title-sm font-semibold text-[var(--ink)]">
                    No friends yet — share your handle or invite link to connect!
                  </span>
                  <span className="font-body text-body-sm text-[var(--ink-3)]">
                    Find people by @username or email, then message or call after they accept.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFindOpen(true)}
                  className="px-4 py-1.5 rounded-full bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
                >
                  <span className="font-label text-label-sm">Find Friends</span>
                </button>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-col min-w-0 gap-0.5">
                  <span className="font-title text-title-sm font-semibold text-[var(--ink)]">
                    {onlineFriendsCount > 0
                      ? `${onlineFriendsCount} friend${onlineFriendsCount === 1 ? '' : 's'} online`
                      : 'Friends are offline right now'}
                  </span>
                  <span className="font-body text-body-sm text-[var(--ink-3)]">
                    Open Friends to message, call or add more people.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('friends')}
                  className="px-4 py-1.5 rounded-full bg-white dark:bg-[#161C24] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-50 hover:bg-slate-100 dark:hover:bg-[#1E2631] shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
                >
                  <span className="font-label text-label-sm font-medium">Open Friends</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </MotionMain>

      <MotionAside
        aria-label="Live activity"
        className="h-full flex flex-col gap-4 overflow-y-auto rounded-2xl bg-[var(--surface-solid)] border border-[var(--line)] shadow-xs p-5 transition-colors duration-200"
      >
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm font-bold text-[var(--ink)]">
              Squad Pulse
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-text)] font-label text-label-sm font-semibold">
              Live
            </span>
          </div>
          <p className="font-body text-body-sm text-[var(--ink-3)]">
            {`${effectivePendingCount} pending request${effectivePendingCount === 1 ? '' : 's'} • ${onlineFriendsCount} online`}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] hover:bg-[var(--surface-hover)] flex items-center justify-between gap-3 transition-colors">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-label text-label-md font-semibold text-[var(--ink)]">
              Friends
            </span>
            <span className="font-body text-body-sm text-[var(--ink-3)] tabular-nums">
              {friendsCount} total •{' '}
              <span className="font-medium text-[var(--status-online)]">
                {onlineFriendsCount} online
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('friends')}
            className="px-3 py-1 rounded-full bg-white dark:bg-[#161C24] border border-slate-300 dark:border-slate-700 font-label text-label-sm font-medium text-slate-900 dark:text-slate-50 hover:bg-slate-100 dark:hover:bg-[#1E2631] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
          >
            Open
          </button>
        </div>

        {effectivePendingCount === 0 && friendsCount === 0 && (
          <p className="p-3.5 rounded-xl bg-[var(--surface-nested)] border border-[var(--line)] font-body text-body-sm text-[var(--ink-3)]">
            No recent activity yet. Add a friend to start messaging and calling.
          </p>
        )}
      </MotionAside>

      <AnimatePresence>
        {findOpen && (
          <FindFriendsModal
            suggestions={suggestions}
            backendEnabled={backendEnabled}
            onClose={() => setFindOpen(false)}
            onSendFriendRequest={onSendFriendRequest}
            onShowToast={onShowToast}
          />
        )}
      </AnimatePresence>
    </>
  );
};

interface FindFriendsModalProps {
  suggestions: FriendProfile[];
  backendEnabled: boolean;
  onClose: () => void;
  onSendFriendRequest?: (input: {
    identifier?: string;
    targetUserId?: string;
  }) => Promise<FriendActionResult>;
  onShowToast: (msg: string) => void;
}

const FindFriendsModal: React.FC<FindFriendsModalProps> = ({
  suggestions,
  backendEnabled,
  onClose,
  onSendFriendRequest,
  onShowToast,
}) => {
  const [query, setQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Record<string, true>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const trimmed = query.trim().replace(/^@/, '');
  const filteredSuggestions = useMemo(() => {
    if (!trimmed) return suggestions.slice(0, 6);
    const needle = trimmed.toLowerCase();
    return suggestions
      .filter(
        (person) =>
          person.name.toLowerCase().includes(needle) ||
          person.username.toLowerCase().includes(needle)
      )
      .slice(0, 8);
  }, [suggestions, trimmed]);

  const sendByIdentifier = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!trimmed || !onSendFriendRequest) return;
    setBusyKey('identifier');
    setFeedback(null);
    try {
      const result = await onSendFriendRequest({ identifier: trimmed });
      const ok =
        result.status === 'sent' ||
        result.status === 'accepted' ||
        result.status === 'already_sent';
      setFeedback({ ok, text: result.message });
      onShowToast(result.message);
      if (ok) setQuery('');
    } finally {
      setBusyKey(null);
    }
  };

  const sendToUser = async (profile: FriendProfile) => {
    if (!onSendFriendRequest) return;
    setBusyKey(profile.id);
    setFeedback(null);
    try {
      const result = await onSendFriendRequest({ targetUserId: profile.id });
      const ok =
        result.status === 'sent' ||
        result.status === 'accepted' ||
        result.status === 'already_sent';
      setFeedback({ ok, text: result.message });
      onShowToast(result.message);
      if (ok) {
        setSentIds((prev) => ({ ...prev, [profile.id]: true }));
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <motion.div
      {...silk.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="find-friends-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-gutter-lg"
    >
      <motion.div
        {...silk.modal}
        onClick={(event) => event.stopPropagation()}
        className="w-full sm:max-w-md max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/60 dark:border-dark-outline-variant/40 shadow-[0_24px_60px_rgba(15,23,42,0.28)] dark:shadow-[0_24px_60px_rgba(3,5,14,0.82)]"
      >
        <div className="shrink-0 flex items-center justify-between gap-gutter-sm px-gutter-lg pt-gutter-lg pb-gutter-sm">
          <div>
            <h2
              id="find-friends-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Find Friends
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Search a @username or email to send a request right here.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Find Friends dialog"
            className="w-9 h-9 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/40 flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary-container dark:focus-visible:ring-dark-secondary"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-gutter-lg pb-gutter-lg flex flex-col gap-gutter-md">
          {!backendEnabled && (
            <p className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/40 px-3 py-2.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Live friend requests require Clerk + Supabase cloud sync.
            </p>
          )}

          <form onSubmit={(event) => void sendByIdentifier(event)} className="flex items-center gap-gutter-xs">
            <div className="relative flex-1 min-w-0">
              <Icon
                name="search"
                size={18}
                className="text-light-outline dark:text-dark-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setFeedback(null);
                }}
                placeholder="@username or email..."
                aria-label="Username or email"
                autoFocus
                disabled={!backendEnabled}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-light-outline-variant dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary-container dark:focus:border-dark-primary focus:outline-none disabled:opacity-60"
              />
            </div>
            <button
              type="submit"
              disabled={!backendEnabled || !trimmed || busyKey === 'identifier'}
              className="px-4 py-2.5 rounded-full bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold font-label text-label-sm whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)]"
            >
              {busyKey === 'identifier' ? 'Sending…' : 'Send'}
            </button>
          </form>

          {feedback && (
            <p
              role="status"
              className={`rounded-xl px-3 py-2 font-body text-body-sm ${
                feedback.ok
                  ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container/30 text-light-on-tertiary-container dark:text-dark-tertiary'
                  : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm uppercase tracking-wider text-light-outline dark:text-dark-on-surface-variant">
              Suggested People
            </span>
            {filteredSuggestions.length === 0 ? (
              <p className="rounded-xl bg-light-surface-container dark:bg-dark-surface-container px-3 py-3 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {trimmed
                  ? 'No matching suggestions — press Send to request by handle or email.'
                  : 'No suggestions yet.'}
              </p>
            ) : (
              filteredSuggestions.map((person) => {
                const isSent = Boolean(sentIds[person.id]);
                const isBusy = busyKey === person.id;
                const presence = resolvePresence(person.status, person.lastSeenAt);
                return (
                  <div
                    key={person.id}
                    className="p-2.5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/35 flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <UserAvatar
                        userId={person.id}
                        name={person.name}
                        avatarUrl={person.avatarUrl ?? undefined}
                        avatarUpdatedAt={person.avatarUpdatedAt}
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                          {person.name}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          @{person.username} • {presence.label}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!backendEnabled || isSent || isBusy}
                      onClick={() => void sendToUser(person)}
                      className={`px-3.5 py-1.5 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-cobalt)] ${
                        isSent
                          ? 'bg-[var(--accent-lime-soft)] border border-[var(--accent-lime-border)] text-[var(--accent-text)]'
                          : 'bg-[var(--accent-fill)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold disabled:opacity-60'
                      }`}
                    >
                      {isSent ? 'Sent' : isBusy ? 'Sending…' : 'Add'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
