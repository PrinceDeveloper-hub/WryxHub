import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FriendActionResult,
  FriendProfile,
  FriendRequestView,
  WorkspaceScreen,
} from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain, VIEW_TRANSITION } from '../components/MotionShell';
import { UserAvatar } from '../components/UserAvatar';
import { TopHeader } from '../components/TopHeader';
import { presenceLabel, resolvePresence } from '../utils/username';
import { silkTransition } from '@/lib/motion';

const springConfig = silkTransition.base;

const tabVariants = {
  inactive: { opacity: 1, scale: 1 },
  active: { opacity: 1, scale: 1 },
};

const listItem = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0 },
};

const suggestionsGrid = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

interface FriendsViewProps {
  friends: FriendProfile[];
  incoming: FriendRequestView[];
  outgoing: FriendRequestView[];
  suggestions: FriendProfile[];
  backendEnabled: boolean;
  currentUsername?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onSendFriendRequest: (input: {
    identifier?: string;
    targetUserId?: string;
  }) => Promise<FriendActionResult>;
  onRespondRequest: (
    requestId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => Promise<FriendActionResult>;
  onRemoveFriend: (friendId: string) => Promise<void>;
  onMessageFriend: (friend: FriendProfile) => void;
  onVoiceCall: (friend: FriendProfile) => void;
  onVideoCall: (friend: FriendProfile) => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

type FriendsTab = 'friends' | 'requests' | 'suggestions';

const statusColor: Record<FriendProfile['status'], string> = {
  online: 'bg-online',
  idle: 'bg-amber-400',
  dnd: 'bg-dark-error',
  offline: 'bg-dark-on-surface-variant/50',
};

function presenceFor(profile: FriendProfile) {
  return presenceLabel(profile.status, profile.lastSeenAt);
}

function presenceTone(profile: FriendProfile) {
  return resolvePresence(profile.status, profile.lastSeenAt).status;
}

function initialsFor(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'ME'
  );
}

function formatTime(timestamp: number) {
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export const FriendsView: React.FC<FriendsViewProps> = ({
  friends,
  incoming,
  outgoing,
  suggestions,
  backendEnabled,
  currentUsername = '',
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onSendFriendRequest,
  onRespondRequest,
  onRemoveFriend,
  onMessageFriend,
  onVoiceCall,
  onVideoCall,
  onStartMeeting,
  onNavigate,
  onShowToast,
}) => {
  const [tab, setTab] = useState<FriendsTab>('friends');
  const [friendFilter, setFriendFilter] = useState<'all' | 'online'>('all');
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [requestBusyId, setRequestBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const incomingCount = incoming.length;
  const friendIds = useMemo(() => new Set(friends.map((friend) => friend.id)), [friends]);
  const outgoingByUser = useMemo(
    () => new Map(outgoing.map((request) => [request.user.id, request])),
    [outgoing]
  );
  const incomingByUser = useMemo(
    () => new Map(incoming.map((request) => [request.user.id, request])),
    [incoming]
  );

  const copyInviteLink = async () => {
    const text = currentUsername
      ? `Add me on WryxHub: @${currentUsername} Â· ${window.location.origin}`
      : window.location.origin;
    try {
      await navigator.clipboard.writeText(text);
      onShowToast('Invite link copied. Share it with a friend!');
    } catch {
      onShowToast(text);
    }
  };

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      if (!searchWrapRef.current?.contains(event.target as Node)) {
        // Keep feedback visible; live suggestions close when focusing away.
      }
      setOpenMenuId(null);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const liveMatches = useMemo(() => {
    const query = identifier.trim().toLowerCase().replace(/^@/, '');
    if (!query) return [];
    const pool = [...suggestions, ...friends];
    return pool
      .filter(
        (profile) =>
          profile.name.toLowerCase().includes(query) ||
          profile.username.toLowerCase().includes(query) ||
          profile.email.toLowerCase().includes(query)
      )
      .slice(0, 5);
  }, [identifier, suggestions, friends]);

  const filteredFriends = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return friends.filter((friend) => {
      if (friendFilter === 'online' && presenceTone(friend) === 'offline') return false;
      if (!query) return true;
      return `${friend.name} ${friend.username} ${friend.email}`
        .toLowerCase()
        .includes(query);
    });
  }, [friendFilter, friends, searchQuery]);

  // Animate suggestions grid with staggered children
  const suggestionItemVariants = {
    hidden: { opacity: 0, y: 16, scale: 0.95 },
    visible: { opacity: 1, y: 0, scale: 1 },
  };

  const filteredSuggestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return suggestions;
    return suggestions.filter((profile) =>
      `${profile.name} ${profile.username} ${profile.email}`
        .toLowerCase()
        .includes(query)
    );
  }, [searchQuery, suggestions]);

  const sendRequest = async (input: { identifier?: string; targetUserId?: string }, label?: string) => {
    if (!backendEnabled) {
      setFeedback({
        kind: 'error',
        text: 'Friends need a live Convex backend.',
      });
      return;
    }
    if (!input.identifier && !input.targetUserId) {
      setFeedback({ kind: 'error', text: 'Enter a username or email.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const result = await onSendFriendRequest(input);
      if (result.status === 'sent' || result.status === 'accepted' || result.status === 'already_sent') {
        setFeedback({
          kind: result.status === 'already_sent' ? 'info' : 'success',
          text: result.message,
        });
        if (input.targetUserId) {
          setSentIds((prev) => (prev.includes(input.targetUserId!) ? prev : [...prev, input.targetUserId!]));
        }
        if (input.identifier) setIdentifier('');
        if (label) onShowToast(result.message);
      } else {
        setFeedback({ kind: 'error', text: result.message || 'User not found' });
      }
    } catch (error) {
      setFeedback({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Could not send friend request.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddForm = async (event: React.FormEvent) => {
    event.preventDefault();
    const raw = identifier.trim();
    if (!raw) {
      setFeedback({ kind: 'error', text: 'Enter a username or email.' });
      return;
    }
    await sendRequest({ identifier: raw });
  };

  const handleRespond = async (
    requestId: string,
    action: 'accept' | 'decline' | 'cancel'
  ) => {
    setRequestBusyId(requestId);
    try {
      const result = await onRespondRequest(requestId, action);
      if (result.status === 'error') {
        setFeedback({ kind: 'error', text: result.message });
      } else {
        setFeedback({ kind: 'success', text: result.message });
        onShowToast(result.message);
      }
    } finally {
      setRequestBusyId(null);
    }
  };

  const removeFriend = async (friend: FriendProfile) => {
    setOpenMenuId(null);
    await onRemoveFriend(friend.id);
    onShowToast(`Removed ${friend.name} from friends.`);
  };

  return (
    <>
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          searchPlaceholder="Search friends..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('party')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Friends and suggestions"
          className="flex-1 min-h-0 flex flex-col gap-gutter-sm overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-10 h-10 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
                <Icon name="group" size={20} />
              </span>
              <div className="flex flex-col">
                <h1 className="font-headline text-headline-md text-dark-on-surface">
                  Friends
                </h1>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  {friends.length} friend{friends.length === 1 ? '' : 's'} Â·{' '}
                  {friends.filter((friend) => presenceTone(friend) !== 'offline').length} online
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-xs">
              {currentUsername && (
                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-dark-surface-container clay-pill font-mono text-mono-sm text-dark-secondary">
                  <Icon name="alternate_email" size={13} />@{currentUsername}
                </span>
              )}
              <button
                type="button"
                onClick={() => void copyInviteLink()}
                className="px-gutter-sm py-1 rounded-full bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface"
              >
                Copy Invite Link
              </button>
              {incomingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('requests')}
                  className="px-gutter-sm py-1 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm tabular-nums"
                >
                  {incomingCount} New Request{incomingCount === 1 ? '' : 's'}
                </button>
              )}
            </div>
          </div>

          {/* Always-accessible Add Friend bar with live instant search */}
          <form
            onSubmit={handleAddForm}
            className="relative p-3 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs"
          >
            <label htmlFor="add-friend-identifier" className="font-label text-label-md text-dark-on-surface">
              Add Friend
            </label>
            <div ref={searchWrapRef} className="flex flex-wrap gap-gutter-sm">
              <div className="relative flex-1 min-w-[200px]">
                <Icon
                  name="search"
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-on-surface-variant pointer-events-none"
                />
                <input
                  id="add-friend-identifier"
                  type="text"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="Username or email (e.g. @username or name@example.com)"
                  autoComplete="off"
                  className="w-full pl-9 pr-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                />
                {identifier.trim() && liveMatches.length > 0 && (
                  <AnimatePresence>
                    <motion.ul
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={VIEW_TRANSITION}
                      className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl bg-dark-surface-container clay-panel border border-dark-outline-variant/60 p-1 flex flex-col gap-1 max-h-64 overflow-y-auto"
                    >
                      {liveMatches.map((profile, index) => {
                        const isFriend = friendIds.has(profile.id);
                        const outgoingRequest = outgoingByUser.get(profile.id);
                        const incomingRequest = incomingByUser.get(profile.id);
                        const sentPending = sentIds.includes(profile.id) || Boolean(outgoingRequest);
                        return (
                          <motion.li
                            key={profile.id}
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ ...springConfig, delay: index * 0.03 }}
                            className="p-2 rounded-lg hover:bg-dark-surface-container-high flex items-center gap-gutter-sm"
                          >
                          <div className="relative shrink-0">
                            <UserAvatar
                              userId={profile.id}
                              name={profile.name}
                              avatarUrl={profile.avatarUrl}
                              avatarUpdatedAt={profile.avatarUpdatedAt}
                              initials={initialsFor(profile.name)}
                              className="w-7 h-7 rounded-full object-cover"
                            />
                            <span
                              className={`absolute bottom-0 right-0 w-2 h-2 rounded-full ring-2 ring-dark-surface-container ${statusColor[presenceTone(profile)]}`}
                              aria-label={presenceFor(profile)}
                            />
                          </div>
                          <span className="flex flex-col min-w-0 flex-1">
                            <span className="font-label text-label-sm text-dark-on-surface truncate">
                              {profile.name}
                            </span>
                            <span className="font-mono text-mono-sm text-dark-secondary truncate">
                              @{profile.username} Â· {presenceFor(profile)}
                            </span>
                          </span>
                          {isFriend ? (
                            <motion.button
                              type="button"
                              onClick={() => onMessageFriend(profile)}
                              whileTap={{ scale: 0.9 }}
                              className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface shrink-0"
                            >
                              Message
                            </motion.button>
                          ) : incomingRequest ? (
                            <span className="flex items-center gap-1 shrink-0">
                              <motion.button
                                type="button"
                                disabled={requestBusyId === incomingRequest.id}
                                onClick={() => void handleRespond(incomingRequest.id, 'accept')}
                                whileTap={{ scale: 0.95 }}
                                className="px-gutter-sm py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
                              >
                                Accept
                              </motion.button>
                              <motion.button
                                type="button"
                                disabled={requestBusyId === incomingRequest.id}
                                onClick={() => void handleRespond(incomingRequest.id, 'decline')}
                                whileTap={{ scale: 0.95 }}
                                className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                              >
                                Decline
                              </motion.button>
                            </span>
                          ) : sentPending ? (
                            <span className="flex items-center gap-1 shrink-0">
                              <motion.span
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={springConfig}
                                className="px-gutter-xs py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant"
                              >
                                Request Sent
                              </motion.span>
                              {outgoingRequest && (
                                <motion.button
                                  type="button"
                                  disabled={requestBusyId === outgoingRequest.id}
                                  onClick={() => void handleRespond(outgoingRequest.id, 'cancel')}
                                  whileTap={{ scale: 0.95 }}
                                  className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                                >
                                  Cancel
                                </motion.button>
                              )}
                            </span>
                          ) : (
                            <motion.button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void sendRequest({ targetUserId: profile.id }, profile.name)
                              }
                              whileTap={{ scale: 0.95 }}
                              className="px-gutter-sm py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm shrink-0"
                            >
                              + Add
                            </motion.button>
                          )}
                        </motion.li>
                        );
                      })}
                    </motion.ul>
                  </AnimatePresence>
                )}
              </div>
              <motion.button
                type="submit"
                disabled={busy || !identifier.trim()}
                whileTap={{ scale: 0.95 }}
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity shrink-0 disabled:opacity-50"
              >
                <Icon name="person_add" size={16} />
                <span className="font-label text-label-md whitespace-nowrap">
                  {busy ? 'Adding...' : 'Add Friend'}
                </span>
              </motion.button>
            </div>
            {feedback && (
              <p
                role="status"
                className={`font-body text-body-sm ${
                  feedback.kind === 'success'
                    ? 'text-online'
                    : feedback.kind === 'error'
                    ? 'text-dark-error'
                    : 'text-dark-secondary'
                }`}
              >
                {feedback.text}
              </p>
            )}
          </form>

          <div role="tablist" aria-label="Friends pages" className="flex items-center gap-gutter-xs">
            {(
              [
                { id: 'friends' as const, label: 'Friends', count: friends.length, icon: 'group' },
                {
                  id: 'requests' as const,
                  label: 'Pending Requests',
                  count: incoming.length + outgoing.length,
                  icon: 'mail',
                },
                {
                  id: 'suggestions' as const,
                  label: 'Suggestions',
                  count: suggestions.length,
                  icon: 'person_search',
                },
              ]
            ).map((item) => (
              <motion.button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                variants={tabVariants}
                initial="inactive"
                animate={tab === item.id ? 'active' : 'inactive'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg font-label text-label-md transition-colors ${
                  tab === item.id
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <Icon name={item.icon} size={14} />
                <span>{item.label}</span>
                <span className="font-mono text-mono-sm tabular-nums">{item.count}</span>
                {item.id === 'requests' && incomingCount > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ ...springConfig, delay: 0.1 }}
                    className="w-2 h-2 rounded-full bg-dark-error"
                    aria-label="New requests"
                  />
                )}
              </motion.button>
            ))}
          </div>

          {tab === 'friends' && (
            <AnimatePresence>
              <motion.div
                key={tab}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={VIEW_TRANSITION}
                className="flex flex-col gap-gutter-sm"
              >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="inline-flex rounded-lg bg-dark-surface-container clay-inset p-0.5">
                  {(['all', 'online'] as const).map((filter) => (
                    <button
                      key={filter}
                      type="button"
                      onClick={() => setFriendFilter(filter)}
                      className={`px-gutter-sm py-1 rounded-md font-label text-label-sm capitalize transition-colors ${
                        friendFilter === filter
                          ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                          : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                      }`}
                    >
                      {filter === 'all' ? 'All Friends' : 'Online'}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  {filteredFriends.length} People
                </span>
              </div>

              {filteredFriends.length === 0 ? (
                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={VIEW_TRANSITION}
                  className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant"
                >
                  {friends.length === 0
                    ? 'No friends yet â€” share your username or invite link to connect!'
                    : 'No friends match this filter.'}
                </motion.p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {filteredFriends.map((friend, index) => (
                    <motion.li
                      key={friend.id}
                      initial="hidden"
                      animate="visible"
                      variants={listItem}
                      transition={{ ...springConfig, delay: index * 0.03 }}
                      className="p-3 rounded-xl bg-dark-surface-container clay-card flex flex-wrap items-center justify-between gap-gutter-sm relative"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <div className="relative shrink-0">
                          <UserAvatar
                            userId={friend.id}
                            name={friend.name}
                            avatarUrl={friend.avatarUrl}
                            avatarUpdatedAt={friend.avatarUpdatedAt}
                            initials={initialsFor(friend.name)}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-dark-surface-container ${
                              statusColor[presenceTone(friend)]
                            }`}
                            aria-label={presenceFor(friend)}
                          />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-title-sm text-dark-on-surface truncate">
                            {friend.name}
                          </span>
                          <span className="font-mono text-mono-sm text-dark-secondary truncate">
                            @{friend.username} Â· {presenceFor(friend)}
                          </span>
                          <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                            {friend.bio || friend.tag || 'WryxHub member'}
                            {(friend.mutualZones > 0 || friend.mutualCrews > 0) &&
                              ` Â· ${friend.mutualZones} mutual zone${
                                friend.mutualZones === 1 ? '' : 's'
                              }, ${friend.mutualCrews} mutual crew${
                                friend.mutualCrews === 1 ? '' : 's'
                              }`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <motion.button
                          type="button"
                          onClick={() => onMessageFriend(friend)}
                          title="Message"
                          aria-label={`Message ${friend.name}`}
                          whileTap={{ scale: 0.9 }}
                          className="w-8 h-8 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center"
                        >
                          <Icon name="chat" size={16} />
                        </motion.button>
                        <motion.button
                          type="button"
                          onClick={() => onVoiceCall(friend)}
                          title="Voice call"
                          aria-label={`Voice call ${friend.name}`}
                          whileTap={{ scale: 0.9 }}
                          className="w-8 h-8 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center"
                        >
                          <Icon name="call" size={16} />
                        </motion.button>
                        <motion.button
                          type="button"
                          onClick={() => onVideoCall(friend)}
                          title="Video call"
                          aria-label={`Video call ${friend.name}`}
                          whileTap={{ scale: 0.9 }}
                          className="w-8 h-8 rounded-lg bg-dark-surface-container-high clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center"
                        >
                          <Icon name="videocam" size={16} />
                        </motion.button>
                        <div className="relative">
                          <motion.button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === friend.id ? null : friend.id))
                            }
                            title="More actions"
                            aria-label={`More actions for ${friend.name}`}
                            whileTap={{ scale: 0.9 }}
                            className="w-8 h-8 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center"
                          >
                            <Icon name="more_vert" size={16} />
                          </motion.button>
                          {openMenuId === friend.id && (
                            <motion.div
                              initial={{ opacity: 0, scale: 0.9, y: -10 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.9, y: 10 }}
                              transition={springConfig}
                              className="absolute right-0 top-9 z-30 w-40 rounded-xl bg-dark-surface-container clay-panel p-1 border border-dark-outline-variant/60"
                            >
                              <motion.button
                                type="button"
                                onClick={() => void removeFriend(friend)}
                                whileTap={{ scale: 0.95 }}
                                className="w-full px-gutter-sm py-1.5 rounded-lg text-left font-label text-label-sm text-dark-error hover:bg-dark-surface-container-high flex items-center gap-gutter-xs"
                              >
                                <Icon name="person_remove" size={14} />
                                Remove Friend
                              </motion.button>
                            </motion.div>
                          )}
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </ul>
              )}
            </motion.div>
            </AnimatePresence>
          )}

          {tab === 'requests' && (
            <AnimatePresence>
              <motion.div
                key={tab}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={VIEW_TRANSITION}
                className="flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-dark-on-surface">
                    Incoming Requests
                  </h2>
                  {incoming.length === 0 ? (
                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={VIEW_TRANSITION}
                      className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant"
                    >
                      No incoming friend requests.
                    </motion.p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {incoming.map((request, index) => (
                        <motion.li
                          key={request.id}
                          initial="hidden"
                          animate="visible"
                          variants={listItem}
                          transition={{ ...springConfig, delay: index * 0.05 }}
                          className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                        >
                          <div className="flex items-center gap-gutter-sm min-w-0">
                            <UserAvatar
                              userId={request.user.id}
                              name={request.user.name}
                              avatarUrl={request.user.avatarUrl}
                              avatarUpdatedAt={request.user.avatarUpdatedAt}
                              initials={initialsFor(request.user.name)}
                              className="w-9 h-9 rounded-full object-cover"
                            />
                            <div className="flex flex-col min-w-0">
                              <span className="font-title text-title-sm text-dark-on-surface truncate">
                                {request.user.name}
                              </span>
                              <span className="font-mono text-mono-sm text-dark-secondary truncate">
                                @{request.user.username} Â· {formatTime(request.createdAt)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-gutter-xs shrink-0">
                            <motion.button
                              type="button"
                              disabled={requestBusyId === request.id}
                              onClick={() => void handleRespond(request.id, 'accept')}
                              whileTap={{ scale: 0.95 }}
                              className="px-gutter-sm py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-50"
                            >
                              Accept
                            </motion.button>
                            <motion.button
                              type="button"
                              disabled={requestBusyId === request.id}
                              onClick={() => void handleRespond(request.id, 'decline')}
                              whileTap={{ scale: 0.95 }}
                              className="px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface font-label text-label-sm disabled:opacity-50"
                            >
                              Decline
                            </motion.button>
                          </div>
                        </motion.li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-col gap-gutter-sm">
                  <h2 className="font-headline text-headline-sm text-dark-on-surface">
                    Sent Requests
                  </h2>
                  {outgoing.length === 0 ? (
                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={VIEW_TRANSITION}
                      className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant"
                    >
                      You have not sent any pending friend requests.
                    </motion.p>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {outgoing.map((request, index) => (
                        <motion.li
                          key={request.id}
                          initial="hidden"
                          animate="visible"
                          variants={listItem}
                          transition={{ ...springConfig, delay: index * 0.05 }}
                          className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                        >
                          <div className="flex items-center gap-gutter-sm min-w-0">
                            <UserAvatar
                              userId={request.user.id}
                              name={request.user.name}
                              avatarUrl={request.user.avatarUrl}
                              avatarUpdatedAt={request.user.avatarUpdatedAt}
                              initials={initialsFor(request.user.name)}
                              className="w-9 h-9 rounded-full object-cover"
                            />
                            <div className="flex flex-col min-w-0">
                              <span className="font-title text-title-sm text-dark-on-surface truncate">
                                {request.user.name}
                              </span>
                              <span className="font-mono text-mono-sm text-dark-secondary truncate">
                                @{request.user.username} Â· {formatTime(request.createdAt)}
                              </span>
                            </div>
                          </div>
                          <motion.button
                            type="button"
                            disabled={requestBusyId === request.id}
                            onClick={() => void handleRespond(request.id, 'cancel')}
                            whileTap={{ scale: 0.95 }}
                            className="px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface font-label text-label-sm disabled:opacity-50"
                          >
                            Cancel
                          </motion.button>
                        </motion.li>
                      ))}
                    </ul>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          )}

          {tab === 'suggestions' && (
            <AnimatePresence>
              <motion.div
                key={tab}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={VIEW_TRANSITION}
                className="flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-headline-sm text-dark-on-surface">
                    People You May Know
                  </h2>
                  <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                    {filteredSuggestions.length} People
                  </span>
                </div>
                {filteredSuggestions.length === 0 ? (
                  <motion.p
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={VIEW_TRANSITION}
                    className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant"
                  >
                    No suggestions right now. Use Add Friend to find someone by username or email.
                  </motion.p>
                ) : (
                  <motion.div
                    initial="hidden"
                    animate="visible"
                    variants={suggestionsGrid}
                    className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm"
                  >
                    {filteredSuggestions.map((profile, index) => {
                      const isFriend = friendIds.has(profile.id);
                      const outgoingRequest = outgoingByUser.get(profile.id);
                      const incomingRequest = incomingByUser.get(profile.id);
                      const sentPending = sentIds.includes(profile.id) || Boolean(outgoingRequest);
                      return (
                        <motion.article
                          key={profile.id}
                          initial="hidden"
                          animate="visible"
                          variants={suggestionItemVariants}
                          transition={{ ...springConfig, delay: index * 0.05 }}
                          className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm"
                        >
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <div className="flex items-center gap-gutter-sm min-w-0">
                            <div className="relative shrink-0">
                              <UserAvatar
                                userId={profile.id}
                                name={profile.name}
                                avatarUrl={profile.avatarUrl}
                                avatarUpdatedAt={profile.avatarUpdatedAt}
                                initials={initialsFor(profile.name)}
                                className="w-10 h-10 rounded-full object-cover"
                              />
                              <span
                                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-dark-surface-container ${
                                  statusColor[presenceTone(profile)]
                                }`}
                                aria-label={presenceFor(profile)}
                              />
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-title text-title-sm text-dark-on-surface truncate">
                                {profile.name}
                              </span>
                              <span className="font-mono text-mono-sm text-dark-secondary truncate">
                                @{profile.username} Â· {presenceFor(profile)}
                              </span>
                              <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                                {profile.mutualZones + profile.mutualCrews > 0
                                  ? `${profile.mutualZones} mutual zone${
                                      profile.mutualZones === 1 ? '' : 's'
                                    } Â· ${profile.mutualCrews} mutual crew${
                                      profile.mutualCrews === 1 ? '' : 's'
                                    }`
                                  : profile.tag || profile.bio || 'New on WryxHub'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {isFriend ? (
                          <div className="flex items-center gap-gutter-xs">
                            <motion.button
                              type="button"
                              onClick={() => onMessageFriend(profile)}
                              whileTap={{ scale: 0.9 }}
                              className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                            >
                              <Icon name="chat" size={14} /> Message
                            </motion.button>
                            <motion.button
                              type="button"
                              onClick={() => onVoiceCall(profile)}
                              whileTap={{ scale: 0.9 }}
                              className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                            >
                              <Icon name="call" size={14} /> Voice
                            </motion.button>
                            <motion.button
                              type="button"
                              onClick={() => onVideoCall(profile)}
                              whileTap={{ scale: 0.9 }}
                              className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                            >
                              <Icon name="videocam" size={14} /> Video
                            </motion.button>
                          </div>
                        ) : incomingRequest ? (
                          <div className="flex items-center gap-gutter-xs">
                            <motion.button
                              type="button"
                              disabled={requestBusyId === incomingRequest.id}
                              onClick={() => void handleRespond(incomingRequest.id, 'accept')}
                              whileTap={{ scale: 0.95 }}
                              className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-50"
                            >
                              <Icon name="check" size={14} /> Accept
                            </motion.button>
                            <motion.button
                              type="button"
                              disabled={requestBusyId === incomingRequest.id}
                              onClick={() => void handleRespond(incomingRequest.id, 'decline')}
                              whileTap={{ scale: 0.95 }}
                              className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface-variant font-label text-label-sm disabled:opacity-50"
                            >
                              Decline
                            </motion.button>
                          </div>
                        ) : sentPending ? (
                          <div className="flex items-center gap-gutter-xs">
                            <motion.span
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={springConfig}
                              className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant"
                            >
                              <Icon name="check" size={14} /> Request Sent
                            </motion.span>
                            {outgoingRequest && (
                              <motion.button
                                type="button"
                                disabled={requestBusyId === outgoingRequest.id}
                                onClick={() => void handleRespond(outgoingRequest.id, 'cancel')}
                                whileTap={{ scale: 0.95 }}
                                className="px-gutter-sm py-1.5 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface disabled:opacity-50"
                              >
                                Cancel
                              </motion.button>
                            )}
                          </div>
                        ) : (
                          <motion.button
                            type="button"
                            disabled={busy}
                            onClick={() => void sendRequest({ targetUserId: profile.id }, profile.name)}
                            whileTap={{ scale: 0.95 }}
                            className="self-start inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg font-label text-label-sm whitespace-nowrap bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 disabled:opacity-50"
                          >
                            <Icon name="person_add" size={14} />
                            <span>Add Friend</span>
                          </motion.button>
                        )}
                      </motion.article>
                    );
                    })}
                  </motion.div>
                )}
              </motion.div>
              </AnimatePresence>
            )}

          <MotionAside
            aria-label="Suggested friends"
            className="h-full flex flex-col gap-gutter-sm overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-dark-on-surface">
                Suggested Friends
              </h2>
              <span className="px-gutter-xs py-1 rounded-full bg-dark-surface-container clay-pill font-mono text-mono-sm text-dark-secondary tabular-nums">
                {suggestions.length}
              </span>
            </div>
            {suggestions.length === 0 ? (
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={VIEW_TRANSITION}
                className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant"
              >
                No other registered users yet. Share your @username or invite link so friends can join.
              </motion.p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {suggestions.slice(0, 6).map((profile) => {
                  const isFriend = friendIds.has(profile.id);
                  const outgoingRequest = outgoingByUser.get(profile.id);
                  const incomingRequest = incomingByUser.get(profile.id);
                  const sentPending = sentIds.includes(profile.id) || Boolean(outgoingRequest);
                  return (
                    <motion.li
                      key={profile.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...springConfig, delay: (6 - suggestions.indexOf(profile)) * 0.05 }}
                      className="p-2.5 rounded-lg bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <div className="relative shrink-0">
                          <UserAvatar
                            userId={profile.id}
                            name={profile.name}
                            avatarUrl={profile.avatarUrl}
                            avatarUpdatedAt={profile.avatarUpdatedAt}
                            initials={initialsFor(profile.name)}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-dark-surface-container ${statusColor[presenceTone(profile)]}`}
                            aria-label={presenceFor(profile)}
                          />
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="font-label text-label-sm text-dark-on-surface truncate">
                            {profile.name}
                          </span>
                          <span className="font-mono text-mono-sm text-dark-secondary truncate">
                            @{profile.username} Â· {presenceFor(profile)}
                          </span>
                        </div>
                      </div>
                      {isFriend ? (
                        <motion.button
                          type="button"
                          onClick={() => onMessageFriend(profile)}
                          whileTap={{ scale: 0.9 }}
                          className="px-gutter-xs py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface shrink-0"
                        >
                          <Icon name="chat" size={12} />
                        </motion.button>
                      ) : incomingRequest ? (
                        <span className="flex items-center gap-1 shrink-0">
                          <motion.button
                            type="button"
                            disabled={requestBusyId === incomingRequest.id}
                            onClick={() => void handleRespond(incomingRequest.id, 'accept')}
                            whileTap={{ scale: 0.95 }}
                            className="px-gutter-xs py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
                          >
                            Accept
                          </motion.button>
                          <motion.button
                            type="button"
                            disabled={requestBusyId === incomingRequest.id}
                            onClick={() => void handleRespond(incomingRequest.id, 'decline')}
                            whileTap={{ scale: 0.95 }}
                            className="px-gutter-xs py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                          >
                            Decline
                          </motion.button>
                        </span>
                      ) : sentPending ? (
                        <span className="flex items-center gap-1 shrink-0">
                          <motion.span
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={springConfig}
                            className="px-gutter-xs py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface-variant"
                          >
                            Sent
                          </motion.span>
                          {outgoingRequest && (
                            <motion.button
                              type="button"
                              disabled={requestBusyId === outgoingRequest.id}
                              onClick={() => void handleRespond(outgoingRequest.id, 'cancel')}
                              whileTap={{ scale: 0.95 }}
                              className="px-gutter-xs py-1 rounded-lg bg-dark-surface-container-high clay-pill font-label text-label-sm text-dark-on-surface"
                            >
                              Cancel
                            </motion.button>
                          )}
                        </span>
                      ) : (
                        <motion.button
                          type="button"
                          disabled={busy}
                          onClick={() => void sendRequest({ targetUserId: profile.id }, profile.name)}
                          whileTap={{ scale: 0.95 }}
                          className="w-7 h-7 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0 disabled:opacity-50"
                          aria-label={`Add ${profile.name}`}
                        >
                          <Icon name="add" size={14} />
                        </motion.button>
                      )}
                    </motion.li>
                  );
                })}
              </ul>
            )}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={VIEW_TRANSITION}
              className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col gap-gutter-xs"
            >
              <span className="font-label text-label-sm text-dark-on-surface">
                Real-time presence
              </span>
              <p className="font-body text-body-sm text-dark-on-surface-variant">
                Status dots update live. Accepted friends appear in Inbox and can join voice or video calls.
              </p>
            </motion.div>
          </MotionAside>
        </section>
      </MotionMain>
    </>
  );
};