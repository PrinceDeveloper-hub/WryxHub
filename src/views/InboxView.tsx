import React, { useEffect, useRef, useState } from 'react';
import { IMAGES } from '../data/mockData';
import { InboxMessage, VoiceChannelPresence, WorkspaceScreen, ZoneItem } from '../types';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

const DEMO_PROFILE_AVATARS: Record<string, string> = {
  'Meera Nair': IMAGES.avatarMeera,
  'Riya Sharma': IMAGES.avatarRiya,
  Aarav: IMAGES.avatarAarav,
  'Kian D\'Souza': IMAGES.avatarAarav,
  'Sana Iqbal': IMAGES.avatarMeera,
  'Rohan Verma': IMAGES.avatarRiya,
  Aman: IMAGES.avatarAarav,
  Priya: IMAGES.avatarMeera,
};

interface InboxViewProps {
  items: InboxMessage[];
  /** Display name of the signed-in user, used to align own messages. */
  currentUserName: string;
  currentUserAvatar: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onMarkRead: (id: string) => void;
  /** Persist mute/unmute for a conversation. */
  onToggleMute: (id: string, muted: boolean) => void;
  onReply: (id: string, text: string) => void;
  /** Start a 1:1 or group call with the selected conversation. */
  onCall: (target: InboxMessage, kind: 'voice' | 'video') => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
  /** Zones are shown as read-only voice-channel presence in the Clan panel. */
  zones: ZoneItem[];
  /** Live voice-channel presence from Convex (one row per zone with joined users). */
  voicePresence?: VoiceChannelPresence[];
}

export const InboxView: React.FC<InboxViewProps> = ({
  items,
  currentUserName,
  currentUserAvatar,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onMarkRead,
  onToggleMute,
  onReply,
  onCall,
  onStartMeeting,
  onNavigate,
  onShowToast,
  zones,
  voicePresence = [],
}) => {
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? '');
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mutedIds, setMutedIds] = useState<string[]>(() =>
    items.filter((item) => item.muted).map((item) => item.id)
  );
  const threadRef = useRef<HTMLDivElement>(null);

  // Follow mute flags that arrive from the backend (or a reload) without
  // clobbering the optimistic toggle while the list itself is unchanged.
  const mutedSignature = items
    .filter((item) => item.muted)
    .map((item) => item.id)
    .join('|');
  useEffect(() => {
    setMutedIds(mutedSignature ? mutedSignature.split('|') : []);
  }, [mutedSignature]);

  const query = searchQuery.trim().toLowerCase();
  const conversations = items.filter(
    (item) =>
      !query ||
      item.senderName.toLowerCase().includes(query) ||
      item.summary.toLowerCase().includes(query) ||
      item.detailText.toLowerCase().includes(query)
  );

  const selectedItem =
    conversations.find((item) => item.id === selectedId) ?? conversations[0] ?? null;

  const clans = items.filter((item) => item.isGroup);
  const directThreads = conversations.filter((item) => !item.isGroup);
  const isCurrentUser = (author: string) =>
    author.trim().toLocaleLowerCase() === currentUserName.trim().toLocaleLowerCase();

  // Read-only roster for the compact Clan sidebar: DM contacts plus clan members.
  const onlineMembers: { name: string; avatar?: string; initials?: string }[] = [];
  const seenMembers = new Set<string>();
  const addOnlineMember = (name: string, avatar?: string, initials?: string) => {
    const key = name.trim().toLocaleLowerCase();
    if (!name || key === currentUserName.trim().toLocaleLowerCase() || seenMembers.has(key)) return;
    seenMembers.add(key);
    onlineMembers.push({ name, avatar, initials });
  };
  directThreads.forEach((item) =>
    addOnlineMember(
      item.senderName,
      item.senderAvatar ?? DEMO_PROFILE_AVATARS[item.senderName],
      item.senderInitials
    )
  );
  clans.forEach((item) =>
    (item.members ?? []).forEach((member) =>
      addOnlineMember(
        member.name,
        member.avatar ?? DEMO_PROFILE_AVATARS[member.name],
        member.initials
      )
    )
  );

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setMenuOpen(false);
    const target = items.find((item) => item.id === id);
    if (target?.unread) onMarkRead(id);
  };

  const toggleMute = (id: string) => {
    const isMuted = mutedIds.includes(id);
    setMutedIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
    onToggleMute(id, !isMuted);
    const name = items.find((item) => item.id === id)?.senderName ?? 'conversation';
    onShowToast(isMuted ? `Unmuted ${name}.` : `Muted ${name}.`);
  };

  const handleVoiceCall = () => {
    if (!selectedItem) return;
    setMenuOpen(false);
    onShowToast(`Starting voice call with ${selectedItem.senderName}...`);
    onCall(selectedItem, 'voice');
  };

  const handleVideoCall = () => {
    if (!selectedItem) return;
    setMenuOpen(false);
    onShowToast(`Starting video call with ${selectedItem.senderName}...`);
    onCall(selectedItem, 'video');
  };

  const handleMarkRead = () => {
    if (!selectedItem) return;
    onMarkRead(selectedItem.id);
    setMenuOpen(false);
    onShowToast(`Marked ${selectedItem.senderName} as read.`);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !draft.trim()) return;
    onReply(selectedItem.id, draft.trim());
    setDraft('');
  };

  // Keep the newest message in view when switching conversations or sending.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [selectedItem?.id, selectedItem?.replies.length]);

  const renderAvatar = (item: InboxMessage, size: string, shape = 'rounded-full') => {
    if (item.isBot) {
      return (
        <span
          className={`${size} ${shape} bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center shrink-0`}
        >
          <Icon name={item.botIcon || 'code'} size={18} />
        </span>
      );
    }
    if (item.senderAvatar) {
      return (
        <SafeImage
          src={item.senderAvatar}
          alt={item.senderName}
          fallbackText={item.senderName.slice(0, 2).toUpperCase()}
          className={`${size} ${shape} object-cover shrink-0`}
        />
      );
    }
    return (
      <span
        className={`${size} ${shape} bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0`}
      >
        <span className="font-label text-label-md">
          {item.senderInitials || item.senderName.slice(0, 2).toUpperCase()}
        </span>
      </span>
    );
  };

  const renderBubble = (
    key: string,
    author: string,
    timestamp: string,
    text: string,
    mine: boolean,
    authorAvatar?: string,
    authorInitials?: string
  ) => (
    <div
      key={key}
      className={`flex gap-gutter-sm items-end ${mine ? 'justify-end' : 'justify-start'}`}
    >
      {!mine && (
        <span className="shrink-0">
          {renderBubbleAvatar(
            author,
            authorAvatar ?? DEMO_PROFILE_AVATARS[author],
            authorInitials,
            'secondary'
          )}
        </span>
      )}
      <div
        className={`p-gutter-sm rounded-xl clay-inset flex flex-col gap-0.5 max-w-[65%] ${
          mine
            ? 'bg-dark-primary-container text-dark-on-primary-container'
            : 'bg-dark-surface-container-lowest text-dark-on-surface'
        }`}
      >
        {!mine && (
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-sm text-dark-secondary">{author}</span>
            <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
              {timestamp}
            </span>
          </div>
        )}
        <p className="font-body text-body-sm">{text}</p>
        {mine && (
          <div className="flex items-center justify-end gap-gutter-sm">
            <span className="font-mono text-mono-sm text-dark-on-primary-container/70 tabular-nums">
              {timestamp}
            </span>
          </div>
        )}
      </div>
      {mine && (
        <span className="shrink-0">
          {renderBubbleAvatar(author, currentUserAvatar || authorAvatar, authorInitials, 'primary')}
        </span>
      )}
    </div>
  );

  const renderBubbleAvatar = (
    author: string,
    avatar: string | undefined,
    initials: string | undefined,
    tone: 'primary' | 'secondary'
  ) => (
    <span
      className={`w-8 h-8 rounded-full ${
        tone === 'primary'
          ? 'bg-dark-primary-container text-dark-on-primary-container'
          : 'bg-dark-secondary-container text-dark-on-secondary-container'
      } flex items-center justify-center shrink-0 overflow-hidden`}
    >
      {avatar ? (
        <SafeImage
          src={avatar}
          alt={`${author} profile`}
          fallbackText={initials || author.slice(0, 2).toUpperCase()}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <span className="font-label text-label-md">
          {initials || author.slice(0, 2).toUpperCase()}
        </span>
      )}
    </span>
  );

  return (
    <>
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          compact
          searchPlaceholder="Search conversations..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Direct messages"
          className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-dark-on-surface">Inbox</h1>
          </div>

          {/* Compact horizontal recent/recently online avatar row */}
          <div
            aria-label="Recent direct messages"
            className="flex items-center gap-gutter-sm overflow-x-auto rounded-2xl bg-dark-surface-container-lowest clay-inset p-gutter-sm"
          >
            {directThreads.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-pressed={isSelected}
                  title={item.senderName}
                  className="flex flex-col items-center gap-0.5 shrink-0 group"
                >
                  <span
                    className={`relative rounded-xl p-0.5 transition-colors ${
                      isSelected
                        ? 'ring-2 ring-dark-secondary'
                        : 'ring-0 group-hover:ring-2 group-hover:ring-dark-outline-variant/60'
                    }`}
                  >
                    {renderAvatar(item, 'w-11 h-11', 'rounded-xl')}
                    {item.unread && !mutedIds.includes(item.id) && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-dark-secondary ring-2 ring-dark-surface-container-lowest" />
                    )}
                  </span>
                  <span
                    className={`font-label text-label-sm max-w-[60px] truncate ${
                      isSelected ? 'text-dark-on-surface' : 'text-dark-on-surface-variant'
                    }`}
                  >
                    <span className="inline-flex items-center gap-gutter-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-online" aria-hidden="true" />
                      {item.senderName.split(' ')[0]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active conversation thread — expands across center pane */}
          <div className="flex-1 min-h-0 flex flex-col gap-gutter-sm">
              {/* Active conversation header */}
              {selectedItem && (
                <div className="flex items-center gap-gutter-sm pb-gutter-sm border-b border-dark-outline-variant/40">
                  {renderAvatar(selectedItem, 'w-9 h-9')}
                  <div className="flex-1 min-w-0 flex flex-col">
                    <span className="font-title text-title-md text-dark-on-surface truncate">
                      {selectedItem.senderName}
                    </span>
                    <span className="inline-flex items-center gap-gutter-xs">
                      <span className="w-2 h-2 rounded-full bg-online" aria-hidden="true" />
                      <span className="font-label text-label-sm text-dark-on-surface-variant">
                        Active now
                      </span>
                      {mutedIds.includes(selectedItem.id) && (
                        <Icon
                          name="notifications_off"
                          size={12}
                          className="text-dark-on-surface-variant"
                        />
                      )}
                    </span>
                  </div>

                  <div className="relative flex items-center gap-gutter-xs shrink-0">
                    <button
                      type="button"
                      onClick={handleVoiceCall}
                      aria-label="Start voice call"
                      title="Voice call"
                      className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center"
                    >
                      <Icon name="call" size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={handleVideoCall}
                      aria-label="Start video call"
                      title="Video call"
                      className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center"
                    >
                      <Icon name="videocam" size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuOpen((open) => !open)}
                      aria-label="Conversation options"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center"
                    >
                      <Icon name="more_vert" size={16} />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        aria-label="Conversation options"
                        className="absolute right-0 top-full mt-1 z-30 w-52 p-gutter-xs rounded-xl bg-dark-surface-container-high clay-panel shadow-lg flex flex-col"
                      >
                        <button
                          role="menuitem"
                          type="button"
                          onClick={handleMarkRead}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon name="done_all" size={16} className="text-dark-on-surface-variant" />
                          <span className="font-label text-label-md text-dark-on-surface">
                            Mark as read
                          </span>
                        </button>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            toggleMute(selectedItem.id);
                            setMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon
                            name={mutedIds.includes(selectedItem.id) ? 'notifications' : 'notifications_off'}
                            size={16}
                            className="text-dark-on-surface-variant"
                          />
                          <span className="font-label text-label-md text-dark-on-surface">
                            {mutedIds.includes(selectedItem.id)
                              ? 'Unmute conversation'
                              : 'Mute conversation'}
                          </span>
                        </button>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={handleVoiceCall}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon name="call" size={16} className="text-dark-on-surface-variant" />
                          <span className="font-label text-label-md text-dark-on-surface">
                            Voice call
                          </span>
                        </button>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={handleVideoCall}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon name="videocam" size={16} className="text-dark-on-surface-variant" />
                          <span className="font-label text-label-md text-dark-on-surface">
                            Video call
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Conversation thread — full-width with proper left/right alignment */}
              <div ref={threadRef} className="flex-1 min-h-0 flex flex-col overflow-y-auto px-gutter-md">
                {selectedItem ? (
                  <div className="flex w-full flex-col gap-gutter-xs">
                    {renderBubble(
                      `${selectedItem.id}-message`,
                      selectedItem.detailAuthor ?? selectedItem.senderName,
                      selectedItem.timestamp,
                      selectedItem.detailText,
                      isCurrentUser(selectedItem.detailAuthor ?? selectedItem.senderName),
                      isCurrentUser(selectedItem.detailAuthor ?? selectedItem.senderName)
                        ? currentUserAvatar
                        : selectedItem.detailAvatar ?? selectedItem.senderAvatar,
                      selectedItem.detailInitials ?? selectedItem.senderInitials
                    )}
                    {selectedItem.replies.map((rep) =>
                      renderBubble(
                        rep.id,
                        rep.author,
                        rep.timestamp,
                        rep.text,
                        isCurrentUser(rep.author),
                        isCurrentUser(rep.author)
                          ? currentUserAvatar
                          : rep.authorAvatar ?? selectedItem.senderAvatar,
                        rep.authorInitials
                      )
                    )}
                  </div>
                ) : (
                  <p className="font-body text-body-md text-dark-on-surface-variant">
                    No conversations yet.
                  </p>
                )}
              </div>

              {/* Message composer — structure unchanged */}
              <div className="mt-auto w-full max-w-3xl mx-auto">
                <form
                  onSubmit={handleSendMessage}
                  className="flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={
                      selectedItem ? `Message ${selectedItem.senderName.split(' ')[0]}...` : 'Select a user...'
                    }
                    aria-label="Message"
                    disabled={!selectedItem}
                    className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0 disabled:cursor-not-allowed"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    disabled={!selectedItem || !draft.trim()}
                    className="w-8 h-8 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Icon name="send" size={16} />
                  </button>
                </form>
              </div>
            </div>
          </section>
      </MotionMain>

      {/* RIGHT PANEL — clans, voice channels, online members */}
      <MotionAside
        aria-label="Created groups"
        className="h-full flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <h2 className="font-headline text-headline-md text-dark-on-surface">Clan</h2>

        <div className="flex flex-col gap-gutter-xs">
          {clans.length === 0 && (
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              No clans created yet.
            </p>
          )}

          {clans.map((item) => {
            const isSelected = selectedItem?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-pressed={isSelected}
                className={`w-full flex items-center gap-gutter-sm p-gutter-xs rounded-xl text-left transition-colors ${
                  isSelected
                    ? 'bg-dark-surface-container-high clay-pill'
                    : 'hover:bg-dark-surface-container'
                }`}
              >
                <span className="relative shrink-0">
                  {renderAvatar(item, 'w-9 h-9')}
                  {item.unread && !mutedIds.includes(item.id) && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-dark-secondary ring-2 ring-dark-surface-container-low" />
                  )}
                </span>
                <span className="flex flex-col min-w-0">
                  <span
                    className={`font-title text-title-md truncate ${
                      isSelected ? 'text-dark-on-surface' : 'text-dark-on-surface-variant'
                    }`}
                  >
                    {item.senderName}
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                    {item.summary}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-gutter-sm border-t border-dark-outline-variant/40 flex flex-col gap-gutter-xs">
          <h3 className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Active Voice Channels
          </h3>
          {voicePresence.length > 0 ? (
            // Group by zoneId and show count
            Object.entries(
              voicePresence.reduce((acc, p) => {
                acc[p.zoneId] = (acc[p.zoneId] || 0) + 1;
                return acc;
              }, {} as Record<string, number>)
            ).map(([zoneId, count]) => {
              const zone = zones.find((z) => z.id === zoneId);
              return (
                <div
                  key={zoneId}
                  className="flex items-center gap-gutter-xs px-gutter-xs py-1 rounded-lg bg-dark-surface-container-lowest clay-inset"
                >
                  <Icon name={zone?.icon || 'headphones'} size={14} className="text-dark-secondary shrink-0" />
                  <span className="font-label text-label-md text-dark-on-surface truncate flex-1">
                    {zone?.name || zoneId}
                  </span>
                  <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                    {count}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="font-body text-body-sm text-dark-on-surface-variant px-gutter-xs py-gutter-xs">
              No active voice channels
            </p>
          )}
        </div>

        <div className="pt-gutter-sm border-t border-dark-outline-variant/40 flex flex-col gap-gutter-xs">
          <h3 className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Online Clan Members
          </h3>
          {onlineMembers.slice(0, 6).map((member) => (
            <div key={member.name} className="flex items-center gap-gutter-xs min-w-0">
              <SafeImage
                src={member.avatar ?? ''}
                alt={member.name}
                fallbackText={member.initials || member.name.slice(0, 2).toUpperCase()}
                className="w-7 h-7 rounded-full object-cover shrink-0"
              />
              <span className="font-body text-body-sm text-dark-on-surface truncate">
                {member.name}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-online shrink-0" aria-hidden="true" />
            </div>
          ))}
        </div>
      </MotionAside>
    </>
  );
};
