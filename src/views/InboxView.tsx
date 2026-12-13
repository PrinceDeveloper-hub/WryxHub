import React, { useState } from 'react';
import { InboxMessage, WorkspaceScreen } from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface InboxViewProps {
  items: InboxMessage[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onMarkRead: (id: string) => void;
  onReply: (id: string, text: string) => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  items,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onMarkRead,
  onReply,
  onStartMeeting,
  onNavigate,
  onShowToast,
}) => {
  const [filter, setFilter] = useState<'all' | 'mentions' | 'invites'>('all');
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id || 'in1');
  const [replyDraft, setReplyDraft] = useState('');

  const filteredItems = items.filter((item) => {
    const matchesFilter =
      filter === 'all' ||
      (filter === 'mentions' && item.category === 'mentions') ||
      (filter === 'invites' && item.category === 'invites');
    const matchesSearch =
      !searchQuery.trim() ||
      item.senderName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.summary.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const selectedItem =
    items.find((i) => i.id === selectedId) || filteredItems[0] || items[0];
  const unreadCount = items.filter((i) => i.unread).length;

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !replyDraft.trim()) return;
    onReply(selectedItem.id, replyDraft.trim());
    setReplyDraft('');
  };

  return (
    <>
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search inbox, mentions, or invites..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Inbox messages and invites"
          className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <h1 className="font-headline text-headline-lg text-dark-on-surface">
                Inbox
              </h1>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container tabular-nums">
                <span className="font-label text-label-sm">
                  {unreadCount} Unread
                </span>
              </span>
            </div>

            <div className="flex items-center gap-gutter-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'mentions', label: 'Mentions' },
                  { id: 'invites', label: 'Party Invites' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-gutter-md py-1.5 rounded-full whitespace-nowrap transition-colors ${
                    filter === tab.id
                      ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  <span className="font-label text-label-md">{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {filteredItems.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <article
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex items-start justify-between gap-gutter-md cursor-pointer transition-all ${
                    isSelected ? 'ring-2 ring-dark-secondary/60' : 'hover:bg-dark-surface-container-high/70'
                  }`}
                >
                  <div className="flex items-start gap-gutter-md min-w-0">
                    {item.isBot ? (
                      <span className="w-10 h-10 rounded-full bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center shrink-0">
                        <Icon name={item.botIcon || 'code'} size={18} />
                      </span>
                    ) : item.senderAvatar ? (
                      <SafeImage
                        src={item.senderAvatar}
                        alt={item.senderName}
                        fallbackText={item.senderName.slice(0, 2).toUpperCase()}
                        className={`w-10 h-10 rounded-full object-cover ring-2 shrink-0 ${
                          item.senderRingClass || 'ring-dark-primary/50'
                        }`}
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                        <span className="font-label text-label-md">
                          {item.senderInitials || 'MN'}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-gutter-sm flex-wrap">
                        <span className="font-title text-title-md text-dark-on-surface">
                          {item.senderName}
                        </span>
                        {item.tag && (
                          <span
                            className={`px-gutter-xs py-0.5 rounded-full ${
                              item.tagStyleClass ||
                              'bg-dark-primary-container text-dark-on-primary-container'
                            }`}
                          >
                            <span className="font-label text-label-sm">{item.tag}</span>
                          </span>
                        )}
                        {item.unread && (
                          <span className="w-2 h-2 rounded-full bg-dark-secondary" title="Unread" />
                        )}
                      </div>
                      <p className="font-body text-body-md text-dark-on-surface-variant mt-0.5">
                        {item.summary}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-gutter-xs shrink-0">
                    <time
                      className={`font-mono text-mono-sm tabular-nums ${
                        isSelected ? 'text-dark-secondary' : 'text-dark-on-surface-variant'
                      }`}
                    >
                      {item.timestamp}
                    </time>
                    {item.category === 'invites' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkRead(item.id);
                          onStartMeeting();
                        }}
                        className="px-gutter-md py-1 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95"
                      >
                        <span className="font-label text-label-sm">Join Party</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </MotionMain>

      {/* 3. RIGHT SIDEBAR — THREAD DETAIL */}
      <MotionAside
        aria-label="Selected message thread"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        {selectedItem && (
          <>
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-md text-dark-on-surface">
                  Thread Detail
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    onMarkRead(selectedItem.id);
                    onShowToast(`Marked thread with ${selectedItem.senderName} as read.`);
                  }}
                  className="px-gutter-sm py-gutter-xs rounded-md bg-dark-surface-container clay-pill text-dark-secondary hover:bg-dark-surface-container-high"
                >
                  <span className="font-label text-label-sm">
                    {selectedItem.unread ? 'Mark Read' : 'Read'}
                  </span>
                </button>
              </div>

              <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  {selectedItem.senderAvatar ? (
                    <SafeImage
                      src={selectedItem.senderAvatar}
                      alt={selectedItem.senderName}
                      fallbackText={selectedItem.senderName.slice(0, 2).toUpperCase()}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                      <span className="font-label text-label-md">
                        {selectedItem.senderInitials || 'BOT'}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md text-dark-on-surface truncate">
                      {selectedItem.senderName}
                    </span>
                    <span className="font-mono text-mono-sm text-dark-secondary truncate">
                      {selectedItem.channelLabel}
                    </span>
                  </div>
                </div>

                <p className="font-body text-body-md text-dark-on-surface-variant">
                  {selectedItem.detailText}
                </p>

                {selectedItem.replies.length > 0 && (
                  <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-dark-outline-variant/40">
                    {selectedItem.replies.map((rep) => (
                      <div
                        key={rep.id}
                        className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset"
                      >
                        <div className="flex items-center justify-between text-mono-sm">
                          <span className="font-label text-label-sm text-dark-secondary">
                            {rep.author}
                          </span>
                          <span className="font-mono text-dark-on-surface-variant tabular-nums">
                            {rep.timestamp}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-dark-on-surface mt-0.5">
                          {rep.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-gutter-xs pt-gutter-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead(selectedItem.id);
                      onStartMeeting();
                    }}
                    className="flex-1 py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95"
                  >
                    <span className="font-label text-label-md">Accept & Join</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead(selectedItem.id);
                      onShowToast('Snoozed invite for 30 minutes.');
                    }}
                    className="px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-on-surface"
                  >
                    <span className="font-label text-label-md">Later</span>
                  </button>
                </div>
              </article>
            </div>

            <form
              onSubmit={handleSendReply}
              className="pt-gutter-sm border-t border-dark-outline-variant/50"
            >
              <div className="flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset">
                <input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={`Reply to ${selectedItem.senderName.split(' ')[0]}...`}
                  aria-label={`Reply to ${selectedItem.senderName}`}
                  className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
                />
                <button
                  type="submit"
                  aria-label="Send reply"
                  className="w-8 h-8 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0"
                >
                  <Icon name="send" size={16} />
                </button>
              </div>
            </form>
          </>
        )}
      </MotionAside>
    </>
  );
};
