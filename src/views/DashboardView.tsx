import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChatMessage, UserSettings, WorkspaceScreen, ZoneItem } from '../types';
import { CHANNEL_SHORTCUTS, IMAGES } from '../data/mockData';
import { filterChannelMessages } from '../utils/workspaceLogic';
import { resolveCustomImage } from '../utils/imageLogic';
import { ChangeableImage } from '../components/ChangeableImage';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';
import { StudySectionTabs, type StudySection } from '../components/study/StudySectionTabs';
import { StudyFileHub } from '../components/study/StudyFileHub';
import { StudyTutor } from '../components/study/StudyTutor';
import { StudyCenter } from '../components/study/StudyCenter';

interface DashboardViewProps {
  activeZone: ZoneItem;
  partyCardImage: string;
  messages: ChatMessage[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  userSettings: UserSettings;
  onSendMessage: (
    channelId: string,
    text: string,
    attachmentImage?: string,
    replyTo?: ChatMessage['replyTo']
  ) => void;
  onAttachImage: (channelId: string) => void;
  onChangeZoneImage: (zoneId: string) => void;
  onChangePartyImage: () => void;
  onToggleReaction: (messageId: string, reactionId: string) => void;
  onStartMeeting: () => void;
  onOpenCreateParty: () => void;
  onOpenMeetingDetails: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
  /** Study Zone sub-tab from the URL (/zones/study/files, ...). */
  studySection?: StudySection;
  onStudySectionChange?: (section: StudySection) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  activeZone,
  partyCardImage,
  messages,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onSendMessage,
  onAttachImage,
  onChangeZoneImage,
  onChangePartyImage,
  onToggleReaction,
  onStartMeeting,
  onOpenCreateParty,
  onOpenMeetingDetails,
  onNavigate,
  onShowToast,
  studySection: studySectionProp,
  onStudySectionChange,
}) => {
  const [activeChannel, setActiveChannel] = useState('general');
  // Study Zone only: chat, files, AI Tutor or Study Center. The route owns the
  // tab when it passes one, so /zones/study/files is shareable.
  const [internalStudySection, setInternalStudySection] = useState<StudySection>('chat');
  const studySection = studySectionProp ?? internalStudySection;
  const setStudySection = (next: StudySection) => {
    setInternalStudySection(next);
    onStudySectionChange?.(next);
  };
  const [draft, setDraft] = useState('');
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  // True while the reader is at (or near) the newest message. New messages
  // then follow; someone reading older messages keeps their place.
  const stickToBottomRef = useRef(true);

  // The reply affordance is scoped to the Study zone so every other zone keeps
  // its existing chat behavior.
  const isStudyZone = activeZone.id === 'study';

  const zoneMessages = filterChannelMessages(
    messages,
    activeZone.id,
    activeChannel,
    searchQuery
  );
  const onlineMembers = activeZone.members?.filter((member) => member.online).length ?? activeZone.onlineMembers ?? 0;

  // Clear a pending reply when the user changes zone or channel.
  useEffect(() => {
    setReplyTarget(null);
    if (!studySectionProp) setInternalStudySection('chat');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeZone.id, activeChannel]);

  const handleFeedScroll = () => {
    const feed = feedRef.current;
    if (!feed) return;
    stickToBottomRef.current = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 96;
  };

  // Keep the newest message in view, but only when the feed is already at the
  // bottom. This keeps the scrolling inside the feed, never the whole page.
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || !stickToBottomRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      feed.scrollTop = feed.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [zoneMessages.length, activeZone.id, activeChannel]);

  // Keep the newest message visible when the window or zoom changes, but only
  // if the reader was already following the conversation.
  useEffect(() => {
    const onResize = () => {
      const feed = feedRef.current;
      if (!feed || !stickToBottomRef.current) return;
      feed.scrollTop = feed.scrollHeight;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // A new zone or channel starts at its newest message.
  useEffect(() => {
    stickToBottomRef.current = true;
    const feed = feedRef.current;
    if (!feed) return;
    const frame = window.requestAnimationFrame(() => {
      feed.scrollTop = feed.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeZone.id, activeChannel]);

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!draft.trim()) return;
    const replyTo = replyTarget
      ? {
          messageId: replyTarget.id,
          authorName: replyTarget.authorName,
          text: replyTarget.text,
        }
      : undefined;
    // Sending always shows the new message at the bottom of the feed.
    stickToBottomRef.current = true;
    onSendMessage(activeChannel, draft.trim(), undefined, replyTo);
    setDraft('');
    setReplyTarget(null);
    setEmojiMenuOpen(false);
  };

  const startReply = (message: ChatMessage) => {
    setReplyTarget(message);
    inputRef.current?.focus();
  };

  const quickEmojis = ['waving_hand', 'rocket_launch', 'local_fire_department', 'favorite', 'auto_awesome'];

  return (
    <>
      {/* 2. CENTER MAIN WORKSPACE */}
      <MotionMain className="h-full flex flex-col min-w-0 min-h-0 lg:overflow-hidden">
        <TopHeader
          searchPlaceholder="Search anything..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        {/* Horizontal Channel Shortcut Row */}
        {!(isStudyZone && studySection !== 'chat') && (
        <nav
          aria-label="Channel shortcuts"
          className="shrink-0 rounded-2xl bg-dark-surface-container-low clay-card px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-xs overflow-x-auto"
        >
          {CHANNEL_SHORTCUTS.map((ch) => {
            const isSelected = activeChannel === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setActiveChannel(ch.id)}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors duration-150 shrink-0 whitespace-nowrap ${
                  isSelected
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface'
                }`}
              >
                <Icon
                  name={ch.icon}
                  size={15}
                  className={isSelected ? '' : ch.iconColor}
                />
                <span className="font-label text-label-md">{ch.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-full bg-dark-secondary-container clay-pill text-dark-on-secondary-container hover:opacity-90 transition-opacity duration-150 shrink-0 whitespace-nowrap"
          >
            <Icon name="add" size={15} />
            <span className="font-label text-label-md">More</span>
          </button>
        </nav>
        )}

        {/* Main Chat & Welcome Container */}
        <section
          aria-label={`${activeZone.name} channel feed`}
          className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-xl gap-gutter-lg"
        >
          <div className="flex-1 min-h-0 flex flex-col gap-gutter-xl">
            {/* Welcome Banner with 3D Hashtag Illustration */}
            <div className="shrink-0 rounded-2xl bg-gradient-to-r from-sky-pastel via-lavender-glow to-lilac-pastel clay-card p-gutter-lg flex flex-col sm:flex-row items-start sm:items-center gap-gutter-xl">
              <ChangeableImage
                src={resolveCustomImage(activeZone.bannerImage, IMAGES.hashtag3d)}
                alt={`${activeZone.name} zone banner illustration`}
                fallbackIcon={activeZone.icon}
                editLabel={`Change ${activeZone.name} zone image`}
                buttonPosition="bottom-right"
                compact
                wrapperClassName="w-24 h-24 rounded-2xl overflow-hidden shrink-0 clay-card"
                className="w-full h-full object-cover"
                onEdit={() => onChangeZoneImage(activeZone.id)}
              />
              <div className="flex-1 flex flex-col items-start gap-gutter-sm">
                <h1 className="font-headline text-headline-lg text-dark-on-surface text-balance">
                  Welcome to {activeChannel === 'general' ? activeZone.name : `${activeZone.name} · ${activeChannel}`}!
                </h1>
                <p className="font-body text-body-md text-dark-on-surface-variant text-pretty max-w-prose">
                  {activeZone.description}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('overview')}
                  className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest transition-colors duration-150"
                >
                  <Icon name="auto_awesome" size={18} className="text-dark-secondary" />
                  <span className="font-label text-label-lg whitespace-nowrap">
                    Explore Features
                  </span>
                </button>
              </div>
            </div>

            {isStudyZone && (
              <StudySectionTabs value={studySection} onChange={setStudySection} />
            )}

            {isStudyZone && studySection !== 'chat' ? (
              <div className="flex-1 min-h-0 flex flex-col">
                {studySection === 'files' && <StudyFileHub onShowToast={onShowToast} />}
                {studySection === 'tutor' && <StudyTutor onShowToast={onShowToast} />}
                {studySection === 'center' && <StudyCenter onShowToast={onShowToast} />}
              </div>
            ) : (
            <div
              ref={feedRef}
              onScroll={handleFeedScroll}
              className="flex-1 min-h-0 flex flex-col gap-gutter-lg overflow-y-auto overscroll-contain pr-1"
            >
              {zoneMessages.length === 0 ? (
                <div className="p-gutter-xl rounded-2xl bg-dark-surface-container clay-card text-center flex flex-col items-center gap-gutter-sm">
                  <Icon name="forum" size={28} className="text-dark-secondary" />
                  <p className="font-title text-title-md text-dark-on-surface">
                    No messages in this channel yet
                  </p>
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    Start the conversation below or switch channels above.
                  </p>
                </div>
              ) : (
                zoneMessages.map((msg) => (
                  <motion.article
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="flex items-start gap-gutter-md"
                  >
                    {msg.isApp ? (
                      <div className="w-10 h-10 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0 ring-2 ring-dark-primary/40">
                        <Icon name={msg.appIcon || 'terminal'} size={20} />
                      </div>
                    ) : (
                      <SafeImage
                        src={msg.authorAvatar || ''}
                        alt={msg.authorName}
                        fallbackText={msg.authorInitials || msg.authorName.slice(0, 2).toUpperCase()}
                        className={`w-10 h-10 rounded-full object-cover shrink-0 ring-2 ${
                          msg.authorRingClass || 'ring-dark-primary/50'
                        } clay-pill`}
                      />
                    )}

                    <div
                      className={`flex flex-col gap-gutter-xs min-w-0 ${
                        msg.meetingCard ? 'flex-1 max-w-md gap-gutter-sm' : ''
                      }`}
                    >
                      <div className="flex items-baseline gap-gutter-sm">
                        <span className="font-title text-title-md text-dark-on-surface">
                          {msg.authorName}
                        </span>
                        {msg.isApp && (
                          <span className="px-gutter-sm py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container">
                            <span className="font-label text-label-sm">APP</span>
                          </span>
                        )}
                        <time className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                          {msg.timestamp}
                        </time>
                      </div>

                      {msg.replyTo && (
                        <div className="max-w-md rounded-lg border-l-2 border-dark-secondary/70 bg-dark-surface-container/70 px-gutter-md py-gutter-xs">
                          <div className="flex items-center gap-gutter-xs">
                            <Icon name="reply" size={13} className="text-dark-secondary shrink-0" />
                            <span className="font-label text-label-sm text-dark-secondary">
                              {msg.replyTo.authorName}
                            </span>
                          </div>
                          <p className="font-body text-body-sm text-dark-on-surface-variant truncate">
                            {msg.replyTo.text}
                          </p>
                        </div>
                      )}

                      {msg.text && (
                        <p className="font-body text-body-lg text-dark-on-surface flex flex-wrap items-center gap-1.5">
                          <span>{msg.text}</span>
                          {msg.inlineIcon && (
                            <Icon
                              name={msg.inlineIcon}
                              size={18}
                              filled
                              className={msg.inlineIconColorClass || 'text-dark-secondary'}
                            />
                          )}
                          {msg.inlineSuffix && <span>{msg.inlineSuffix}</span>}
                        </p>
                      )}

                      {msg.attachmentImage && (
                        <div className="mt-1 max-w-sm rounded-2xl overflow-hidden bg-dark-surface-container clay-card">
                          <SafeImage
                            src={msg.attachmentImage}
                            alt={`Image shared by ${msg.authorName}`}
                            fallbackIcon="image"
                            className="w-full max-h-56 object-cover"
                          />
                        </div>
                      )}

                      {msg.meetingCard && (
                        <article className="p-gutter-lg rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-md">
                          <header className="flex items-center justify-between gap-gutter-sm">
                            <div className="flex items-center gap-gutter-sm">
                              <span className="w-9 h-9 rounded-md bg-dark-surface-container-high text-dark-secondary clay-pill flex items-center justify-center shrink-0">
                                <Icon name="calendar_month" size={20} />
                              </span>
                              <div>
                                <h3 className="font-title text-title-md text-dark-on-surface">
                                  {msg.meetingCard.title}
                                </h3>
                                <p className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                                  {msg.meetingCard.schedule}
                                </p>
                              </div>
                            </div>
                          </header>
                          <p className="font-body text-body-md text-dark-on-surface-variant">
                            {msg.meetingCard.description}
                          </p>
                          <footer className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-dark-outline-variant/50">
                            <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                              {msg.meetingCard.attending} attending
                            </span>
                            <button
                              type="button"
                              onClick={onOpenMeetingDetails}
                              className="px-gutter-md py-gutter-xs rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity duration-150"
                            >
                              <span className="font-label text-label-md">View Details</span>
                            </button>
                          </footer>
                        </article>
                      )}

                      {msg.reactions.length > 0 && (
                        <div className="flex items-center gap-gutter-sm pt-gutter-xs flex-wrap">
                          {msg.reactions.map((rx) => (
                            <motion.button
                              key={rx.id}
                              type="button"
                              whileTap={{ scale: 0.92 }}
                              onClick={() => onToggleReaction(msg.id, rx.id)}
                              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full transition-all duration-150 ${
                                rx.reacted
                                  ? 'bg-dark-primary-container clay-btn-primary text-dark-on-primary-container'
                                  : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high'
                              }`}
                            >
                              <Icon
                                name={rx.icon}
                                size={14}
                                filled
                                className={rx.reacted ? '' : rx.iconColorClass}
                              />
                              <span className="font-label text-label-md tabular-nums">
                                {rx.count}
                              </span>
                            </motion.button>
                          ))}
                        </div>
                      )}

                      {isStudyZone && !msg.isApp && (
                        <button
                          type="button"
                          onClick={() => startReply(msg)}
                          aria-label={`Reply to ${msg.authorName}`}
                          className="self-start inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full text-dark-on-surface-variant hover:text-dark-secondary hover:bg-dark-surface-container transition-colors duration-150"
                        >
                          <Icon name="reply" size={14} />
                          <span className="font-label text-label-sm">Reply</span>
                        </button>
                      )}
                    </div>
                  </motion.article>
                ))
              )}
            </div>
            )}
          </div>

          {!(isStudyZone && studySection !== 'chat') && (
          <div className="shrink-0 pt-gutter-md border-t border-dark-outline-variant/50 relative">
            <AnimatePresence>
              {emojiMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.94 }}
                  transition={{ duration: 0.14 }}
                  className="absolute bottom-16 right-4 z-30 rounded-2xl bg-dark-surface-container clay-panel p-gutter-sm flex items-center gap-gutter-xs"
                >
                  {quickEmojis.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        onSendMessage(activeChannel, `Sent a reaction [${em.replace(/_/g, ' ')}]`);
                        setEmojiMenuOpen(false);
                      }}
                      className="w-9 h-9 rounded-xl hover:bg-dark-surface-container-high flex items-center justify-center text-dark-secondary"
                      aria-label={`Send ${em}`}
                    >
                      <Icon name={em} size={18} filled />
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {replyTarget && (
              <div className="mb-gutter-sm flex items-center justify-between gap-gutter-sm rounded-xl bg-dark-surface-container px-gutter-md py-gutter-xs border border-dark-outline-variant/40">
                <div className="min-w-0">
                  <span className="font-label text-label-sm text-dark-secondary">
                    Replying to {replyTarget.authorName}
                  </span>
                  <p className="font-body text-body-sm text-dark-on-surface-variant truncate">
                    {replyTarget.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  aria-label="Cancel reply"
                  className="w-7 h-7 rounded-lg hover:bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center shrink-0 transition-colors duration-150"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="flex items-center justify-between gap-gutter-sm p-gutter-sm rounded-2xl bg-dark-surface-container-lowest clay-inset"
            >
              <button
                type="button"
                onClick={() => onAttachImage(activeChannel)}
                aria-label="Add image attachment"
                title="Share an image in channel"
                className="w-9 h-9 rounded-xl bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-secondary flex items-center justify-center shrink-0 transition-colors duration-150"
              >
                <Icon name="add_photo_alternate" size={20} />
              </button>

              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`Message #${activeChannel === 'general' ? activeZone.name : activeChannel}...`}
                aria-label="Message input"
                className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-md text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
              />

              <div className="flex items-center gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={() => onShowToast('Squad Boost gift sent to channel!')}
                  aria-label="Send gift"
                  className="w-9 h-9 rounded-xl hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors duration-150"
                >
                  <Icon name="featured_seasonal_and_gifts" size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSendMessage(activeChannel, 'Shared a 60fps highlight GIF');
                  }}
                  aria-label="Insert GIF"
                  className="px-gutter-sm h-9 rounded-xl hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors duration-150"
                >
                  <span className="font-label text-label-md">GIF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEmojiMenuOpen((prev) => !prev)}
                  aria-label="Insert emoji"
                  className="w-9 h-9 rounded-xl hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors duration-150"
                >
                  <Icon name="sentiment_satisfied" size={20} />
                </button>
                <button
                  type="submit"
                  aria-label="Send message"
                  className="w-10 h-9 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center transition-opacity duration-150"
                >
                  <Icon name="send" size={18} />
                </button>
              </div>
            </form>
          </div>
          )}
        </section>
      </MotionMain>

      {/* 3. FULL-HEIGHT RIGHT SIDEBAR — PARTIES */}
      <MotionAside
        aria-label={`Parties and ${activeZone.name} zone info`}
        className="min-h-0 flex flex-col gap-gutter-lg overflow-y-auto overscroll-contain rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-md text-dark-on-surface">Parties</h2>
          <button
            type="button"
            onClick={() => onNavigate('crew')}
            className="text-dark-secondary hover:underline font-label text-label-md"
          >
            See All
          </button>
        </div>

        {/* Create or Join a Party Card */}
        <div className="rounded-2xl bg-gradient-to-b from-sky-pastel via-lavender-glow to-lilac-pastel clay-card p-gutter-lg flex flex-col items-center text-center gap-gutter-md">
          <ChangeableImage
            src={resolveCustomImage(partyCardImage, IMAGES.parties3d)}
            alt="3D illustration of friends hanging out in a Party"
            fallbackIcon="sports_esports"
            editLabel="Change party artwork"
            buttonPosition="top-right"
            compact
            wrapperClassName="w-full h-36 rounded-xl overflow-hidden clay-card"
            className="w-full h-full object-cover"
            onEdit={onChangePartyImage}
          />
          <div className="flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md text-dark-on-surface">
              Create or Join a Party
            </h3>
            <p className="font-body text-body-sm text-dark-on-surface-variant text-pretty">
              Chat, play and have fun together!
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCreateParty}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 transition-opacity duration-150"
          >
            <Icon name="sports_esports" size={18} />
            <span className="font-label text-label-lg whitespace-nowrap">Create Party</span>
          </button>
        </div>

        {/* Zone Information Card */}
        <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded-md bg-dark-surface-container-high text-dark-secondary clay-pill flex items-center justify-center">
                <Icon name={activeZone.icon} size={18} />
              </span>
              <div>
                <h3 className="font-title text-title-md text-dark-on-surface">
                  {activeZone.name}
                </h3>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Zone Information
                </p>
              </div>
            </div>
          </header>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col gap-0.5">
              <span className="font-title text-title-md text-dark-secondary tabular-nums">
                {activeZone.onlineMembers}
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Online Members
              </span>
            </div>
            <div className="p-gutter-sm rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col gap-0.5">
              <span className="font-title text-title-md text-dark-primary tabular-nums">
                {activeZone.messageCount.toLocaleString()}
              </span>
              <span className="font-body text-body-sm text-dark-on-surface-variant">
                Messages
              </span>
            </div>
          </div>
        </article>

        {/* Zone Settings */}
        <section aria-labelledby="zone-settings-heading" className="flex flex-col gap-gutter-xs">
          <h3
            id="zone-settings-heading"
            className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant px-gutter-xs"
          >
            Zone Settings
          </h3>
          <div className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-150"
            >
              <span className="flex items-center gap-gutter-sm">
                <Icon name="notifications_active" size={18} className="text-dark-secondary" />
                <span className="font-body text-body-md">Notifications</span>
              </span>
              <Icon name="chevron_right" size={18} className="text-dark-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('admin-users')}
              className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-150"
            >
              <span className="flex items-center gap-gutter-sm">
                <Icon name="shield_person" size={18} className="text-dark-primary" />
                <span className="font-body text-body-md">Permissions</span>
              </span>
              <Icon name="chevron_right" size={18} className="text-dark-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('admin-moderation')}
              className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill hover:bg-dark-surface-container-high text-dark-on-surface transition-colors duration-150"
            >
              <span className="flex items-center gap-gutter-sm">
                <Icon name="tune" size={18} className="text-dark-tertiary" />
                <span className="font-body text-body-md">Customize Zone</span>
              </span>
              <Icon name="chevron_right" size={18} className="text-dark-on-surface-variant" />
            </button>
          </div>
        </section>

        {/* Members List */}
        <section aria-labelledby="members-heading" className="flex-1 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between px-gutter-xs">
            <h3
              id="members-heading"
              className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant"
            >
              Members
            </h3>
            <span className="font-label text-label-sm text-dark-tertiary tabular-nums">
              {onlineMembers} Online
            </span>
          </div>

          <ul className="flex flex-col gap-gutter-xs">
            {activeZone.members?.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between px-gutter-sm py-gutter-xs rounded-lg hover:bg-dark-surface-container transition-colors"
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="relative shrink-0">
                    <SafeImage
                      src={member.avatar || ''}
                      alt={member.name}
                      fallbackText={member.initials || member.name.slice(0, 2).toUpperCase()}
                      className="w-8 h-8 rounded-full object-cover"
                    />
                    {member.online && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-online ring-2 ring-dark-surface-container-low" />
                    )}
                  </div>
                  <span className="font-label text-label-md text-dark-on-surface truncate">
                    {member.name}
                  </span>
                </div>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  {member.role}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </MotionAside>
    </>
  );
};
