import React, { useMemo, useState } from 'react';
import { FriendRequestRecord, FriendSuggestion, WorkspaceScreen } from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface FriendsViewProps {
  suggestions: FriendSuggestion[];
  requests: FriendRequestRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onSendRequest: (target: { id?: string; name: string; handle: string }) => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}

type FriendsTab = 'suggestions' | 'requests';

export const FriendsView: React.FC<FriendsViewProps> = ({
  suggestions,
  requests,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onSendRequest,
  onStartMeeting,
  onNavigate,
}) => {
  const [tab, setTab] = useState<FriendsTab>('suggestions');
  const [customHandle, setCustomHandle] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const isPending = (suggestion: FriendSuggestion) =>
    requests.some(
      (request) =>
        request.id === suggestion.id ||
        request.handle.toLowerCase() === suggestion.handle.toLowerCase()
    );

  const filteredSuggestions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return suggestions;
    return suggestions.filter((suggestion) =>
      `${suggestion.name} ${suggestion.handle} ${suggestion.role}`
        .toLowerCase()
        .includes(query)
    );
  }, [searchQuery, suggestions]);

  const submitCustomRequest = (event: React.FormEvent) => {
    event.preventDefault();
    const raw = customHandle.trim();
    if (!raw) {
      setCustomError('Enter a handle or email.');
      return;
    }
    const normalizedHandle = raw.startsWith('@') || raw.includes('@')
      ? raw
      : `@${raw}`;
    if (
      requests.some(
        (request) => request.handle.toLowerCase() === normalizedHandle.toLowerCase()
      )
    ) {
      setCustomError('You already sent a request to this person.');
      return;
    }
    setCustomError(null);
    onSendRequest({
      id: `custom-${normalizedHandle.toLowerCase()}`,
      name: normalizedHandle,
      handle: normalizedHandle,
    });
    setCustomHandle('');
  };

  const formatSentAt = (timestamp: number) => {
    const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  return (
    <>
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          searchPlaceholder="Search people or handles..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Friends and suggestions"
          className="flex-1 min-h-0 flex flex-col gap-gutter-md overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-10 h-10 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0">
                <Icon name="person_add" size={20} />
              </span>
              <div className="flex flex-col">
                <h1 className="font-headline text-headline-md text-dark-on-surface">
                  Friends
                </h1>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Suggested people and friend requests you sent.
                </p>
              </div>
            </div>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm tabular-nums">
              {requests.length} Request{requests.length === 1 ? '' : 's'} Sent
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Friends pages"
            className="flex items-center gap-gutter-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'suggestions'}
              onClick={() => setTab('suggestions')}
              className={`px-gutter-md py-1.5 rounded-lg font-label text-label-md transition-colors ${
                tab === 'suggestions'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              Suggestions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'requests'}
              onClick={() => setTab('requests')}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg font-label text-label-md transition-colors ${
                tab === 'requests'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span>Requests</span>
              <span className="font-mono text-mono-sm tabular-nums">{requests.length}</span>
            </button>
          </div>

          {tab === 'suggestions' ? (
            <>
              <form
                onSubmit={submitCustomRequest}
                className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs"
              >
                <label
                  htmlFor="friend-request-handle"
                  className="font-label text-label-md text-dark-on-surface"
                >
                  Send a friend request to anyone
                </label>
                <div className="flex flex-wrap gap-gutter-sm">
                  <input
                    id="friend-request-handle"
                    type="text"
                    value={customHandle}
                    onChange={(event) => setCustomHandle(event.target.value)}
                    placeholder="@handle or email"
                    className="flex-1 min-w-[200px] px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity shrink-0"
                  >
                    <Icon name="send" size={16} />
                    <span className="font-label text-label-md whitespace-nowrap">
                      Send Request
                    </span>
                  </button>
                </div>
                {customError && (
                  <p role="alert" className="font-body text-body-sm text-dark-error">
                    {customError}
                  </p>
                )}
              </form>

              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-dark-on-surface">
                  Suggested Friends
                </h2>
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  {filteredSuggestions.length} People
                </span>
              </div>

              {filteredSuggestions.length === 0 ? (
                <p className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                  No suggestions match your search.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {filteredSuggestions.map((suggestion) => {
                    const pending = isPending(suggestion);
                    return (
                      <article
                        key={suggestion.id}
                        className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                      >
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <div className="relative shrink-0">
                            <SafeImage
                              src={suggestion.avatar ?? ''}
                              alt={suggestion.name}
                              fallbackText={suggestion.initials ?? suggestion.name.slice(0, 2)}
                              className="w-10 h-10 rounded-full object-cover"
                            />
                            {suggestion.online && (
                              <span
                                className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-online ring-2 ring-dark-surface-container"
                                aria-label="Online"
                              />
                            )}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-title text-title-sm text-dark-on-surface truncate">
                              {suggestion.name}
                            </span>
                            <span className="font-mono text-mono-sm text-dark-secondary truncate">
                              {suggestion.handle}
                            </span>
                            <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                              {suggestion.role} · {suggestion.mutualZones} mutual zone
                              {suggestion.mutualZones === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() =>
                            onSendRequest({
                              id: suggestion.id,
                              name: suggestion.name,
                              handle: suggestion.handle,
                            })
                          }
                          className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                            pending
                              ? 'bg-dark-surface-container-high clay-pill text-dark-on-surface-variant cursor-default'
                              : 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95'
                          }`}
                        >
                          <Icon name={pending ? 'check' : 'person_add'} size={14} />
                          <span>{pending ? 'Request Sent' : 'Add Friend'}</span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-dark-on-surface">
                Sent Friend Requests
              </h2>
              {requests.length === 0 ? (
                <p className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant">
                  You have not sent any friend requests yet. Open Suggestions and add
                  someone.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {requests.map((request) => (
                    <li
                      key={request.id}
                      className="p-3 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-sm text-dark-on-surface truncate">
                          {request.name}
                        </span>
                        <span className="font-mono text-mono-sm text-dark-secondary truncate">
                          {request.handle}
                        </span>
                      </div>
                      <div className="flex items-center gap-gutter-sm shrink-0">
                        <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                          {formatSentAt(request.sentAt)}
                        </span>
                        <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                          Pending
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </MotionMain>

      <MotionAside
        aria-label="Friend request summary"
        className="h-full flex flex-col gap-gutter-sm overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <h2 className="font-headline text-headline-sm text-dark-on-surface">
          Friend Requests
        </h2>
        <div className="p-3.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-dark-on-surface">
              Sent This Session
            </span>
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              Requests stay pending until they are accepted.
            </span>
          </div>
          <span className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container-lowest clay-inset font-mono text-mono-md text-dark-secondary tabular-nums">
            {requests.length}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-dark-on-surface">
            Anyone, anywhere
          </span>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            Use the handle field to send a request to any member, even if they are
            not in your suggestions.
          </p>
        </div>
      </MotionAside>
    </>
  );
};
