import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { IMAGES } from '../data/mockData';
import { CallParticipant, UserSettings, WorkspaceScreen } from '../types';
import { formatCallTimer } from '../utils/workspaceLogic';
import { resolveCustomImage } from '../utils/imageLogic';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface CallMessage {
  id: string;
  authorName: string;
  avatar?: string;
  initials?: string;
  timestamp: string;
  text: string;
}

interface VideoCallViewProps {
  roomTitle: string;
  callKind: 'voice' | 'video';
  participants: CallParticipant[];
  screenShareImage: string;
  userSettings: UserSettings;
  /** Chat lines streamed from Convex for the active call room. */
  remoteMessages?: CallMessage[];
  /** Persist an in-call chat message. */
  onSendChat?: (text: string) => void;
  /** Persist local mic/camera/screen-share changes for the call roster. */
  onMediaChange?: (patch: {
    isMuted?: boolean;
    isCameraOn?: boolean;
    isScreenSharing?: boolean;
  }) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onChangeScreenShare: () => void;
  onEndCall: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
}

const INITIAL_CALL_MESSAGES: CallMessage[] = [
  {
    id: 'cm1',
    authorName: 'Riya Sharma',
    avatar: IMAGES.avatarRiya,
    timestamp: '4:34 PM',
    text: 'That cyber-arena lighting pass looks super crisp on the shared screen!',
  },
  {
    id: 'cm2',
    authorName: 'Aarav',
    avatar: IMAGES.avatarAarav,
    timestamp: '4:35 PM',
    text: "60fps stream is locked in. Let's review the HUD telemetry next.",
  },
  {
    id: 'cm3',
    authorName: 'Meera Nair',
    initials: 'MN',
    timestamp: '4:36 PM',
    text: 'Recording notes in the Design zone doc!',
  },
];

const DEFAULT_CALL_PARTICIPANTS: CallParticipant[] = [
  { id: 'p-riya', name: 'Riya Sharma', avatar: IMAGES.avatarRiya },
  { id: 'p-aarav', name: 'Aarav', avatar: IMAGES.avatarAarav },
  { id: 'p-meera', name: 'Meera Nair', initials: 'MN' },
];

export const VideoCallView: React.FC<VideoCallViewProps> = ({
  roomTitle,
  callKind,
  participants,
  screenShareImage,
  userSettings,
  remoteMessages,
  onSendChat,
  onMediaChange,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onChangeScreenShare,
  onEndCall,
  onNavigate,
  onShowToast,
}) => {
  const userAvatar = resolveCustomImage(userSettings.avatarUrl, IMAGES.avatarTrishit);
  const roster = participants.length > 0 ? participants : DEFAULT_CALL_PARTICIPANTS;
  const isVideoCall = callKind === 'video';
  const [elapsedSec, setElapsedSec] = useState(0);
  const [layoutMode, setLayoutMode] = useState<'screen' | 'grid'>(isVideoCall ? 'screen' : 'grid');
  const [pinned, setPinned] = useState(false);
  const [expandedStage, setExpandedStage] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(isVideoCall);
  const [sharing, setSharing] = useState(isVideoCall);
  const [recording, setRecording] = useState(false);
  const [rightTab, setRightTab] = useState<'chat' | 'people'>('chat');
  const [callMessages, setCallMessages] = useState<CallMessage[]>(INITIAL_CALL_MESSAGES);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formatTimer = formatCallTimer;

  const remoteSignature = remoteMessages?.length
    ? `${remoteMessages.length}:${remoteMessages[remoteMessages.length - 1].id}`
    : '';

  // Merge chat lines persisted by Convex into the local call transcript.
  useEffect(() => {
    if (!remoteMessages?.length) return;
    setCallMessages(remoteMessages);
  }, [remoteSignature]);

  const handleSendCallMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!draft.trim()) return;
    const now = new Date();
    const ts = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const text = draft.trim();
    setCallMessages((prev) => [
      ...prev,
      {
        id: `cm-${Date.now()}`,
        authorName: userSettings.displayName,
        avatar: userAvatar,
        timestamp: ts,
        text,
      },
    ]);
    onSendChat?.(text);
    setDraft('');
  };

  const visibleMessages = callMessages.filter(
    (m) =>
      !searchQuery.trim() ||
      m.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.authorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      {/* 2. CENTER MAIN WORKSPACE — ACTIVE VIDEO CALL & SCREEN SHARE */}
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search anything..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => setRightTab('people')}
          onStartMeeting={() => {}}
          inCall
          callTimer={formatTimer(elapsedSec)}
          onEndCall={onEndCall}
        />

        {/* Call Status & Layout Bar */}
        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container inline-flex items-center gap-1 shrink-0">
              <Icon name="sensors" size={14} filled />
              <span className="font-label text-label-sm">LIVE</span>
            </span>
            <div className="flex items-center gap-gutter-sm min-w-0">
              <h1 className="font-title text-title-md text-dark-on-surface truncate">
                {roomTitle}
              </h1>
              {isVideoCall && (
                <span className="font-mono text-mono-sm text-dark-secondary shrink-0">
                  1080p · 60fps
                </span>
              )}
              {recording && (
                <span className="px-gutter-sm py-0.5 rounded-full bg-dark-error-container text-dark-on-error-container font-label text-label-sm shrink-0">
                  REC
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() => setLayoutMode('screen')}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'screen'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container text-dark-on-surface-variant clay-pill hover:bg-dark-surface-container-high hover:text-dark-on-surface'
              }`}
            >
              <Icon name="present_to_all" size={15} />
              <span className="font-label text-label-md">Screen Share</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'grid'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container text-dark-on-surface-variant clay-pill hover:bg-dark-surface-container-high hover:text-dark-on-surface'
              }`}
            >
              <Icon name="grid_view" size={15} />
              <span className="font-label text-label-md">Grid</span>
            </button>
          </div>
        </div>

        {/* Main Call & Screen Share Stage */}
        <section
          aria-label="Active screen share and video participants"
          className="flex-1 flex flex-col justify-between rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg gap-gutter-md"
        >
          {/* Primary Screen Share Viewport */}
          {layoutMode === 'screen' && sharing && (
            <div className="relative rounded-2xl bg-dark-surface-container-lowest clay-card overflow-hidden">
              <SafeImage
                src={resolveCustomImage(screenShareImage, IMAGES.screenSharePreview)}
                alt={`${userSettings.displayName} sharing 3D arena level editor screen`}
                fallbackIcon="screen_share"
                className={`w-full object-cover transition-all duration-200 ${
                  expandedStage ? 'h-[460px]' : 'h-[360px]'
                }`}
              />

              {/* Top-Left Presenter Badge */}
              <div className="absolute top-3 left-3 inline-flex items-center gap-gutter-sm px-gutter-md py-1.5 rounded-full bg-dark-surface-container-lowest/90 border border-dark-secondary/40 clay-pill">
                <Icon name="screen_share" size={16} className="text-dark-secondary" />
                <span className="font-label text-label-md text-dark-on-surface">
                  {userSettings.displayName} is sharing screen
                </span>
              </div>

              {/* Top-Right Stage Controls */}
              <div className="absolute top-3 right-3 flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={onChangeScreenShare}
                  aria-label="Change shared screen image"
                  className="inline-flex items-center gap-1 px-2.5 h-9 rounded-xl bg-dark-surface-container-lowest/90 clay-pill text-dark-on-surface hover:bg-dark-primary-container hover:text-dark-on-primary-container transition-colors"
                >
                  <Icon name="photo_camera" size={16} />
                  <span className="font-label text-label-sm">Change Screen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPinned((p) => !p);
                    onShowToast(pinned ? 'Screen share unpinned.' : 'Screen share pinned to stage.');
                  }}
                  aria-label="Pin screen share"
                  className={`w-9 h-9 rounded-xl bg-dark-surface-container-lowest/90 clay-pill flex items-center justify-center transition-colors ${
                    pinned ? 'text-dark-primary' : 'text-dark-on-surface hover:text-dark-secondary'
                  }`}
                >
                  <Icon name="push_pin" size={18} filled={pinned} />
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedStage((e) => !e)}
                  aria-label="Fullscreen screen share"
                  className="w-9 h-9 rounded-xl bg-dark-surface-container-lowest/90 clay-pill text-dark-on-surface hover:text-dark-secondary flex items-center justify-center transition-colors"
                >
                  <Icon name={expandedStage ? 'fullscreen_exit' : 'fullscreen'} size={18} />
                </button>
              </div>
            </div>
          )}

          {/* Participant Video Tiles Row */}
          <div
            className={`grid gap-gutter-md ${
              layoutMode === 'grid' || !sharing
                ? 'grid-cols-1 sm:grid-cols-2 flex-1'
                : 'grid-cols-2 xl:grid-cols-4'
            }`}
          >
            {/* Tile 1: Trishit Karmakar */}
            <article
              className={`relative rounded-xl bg-dark-surface-container clay-card p-gutter-md flex flex-col items-center justify-center gap-gutter-sm ${
                micOn ? 'ring-2 ring-online/70' : ''
              }`}
            >
              <span className="absolute top-2 right-2 px-gutter-sm py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container">
                <span className="font-label text-label-sm">Host</span>
              </span>
              <div className="relative mt-gutter-xs">
                {camOn ? (
                  <SafeImage
                    src={userAvatar}
                    alt={userSettings.displayName}
                    fallbackText="TK"
                    className={`rounded-full object-cover ring-2 ring-online ${
                      layoutMode === 'grid' || !sharing ? 'w-20 h-20' : 'w-14 h-14'
                    }`}
                  />
                ) : (
                  <div
                    className={`rounded-full bg-dark-surface-container-highest text-dark-on-surface flex items-center justify-center ${
                      layoutMode === 'grid' || !sharing ? 'w-20 h-20' : 'w-14 h-14'
                    }`}
                  >
                    <Icon name="videocam_off" size={24} className="text-dark-on-surface-variant" />
                  </div>
                )}
              </div>
              <div className="w-full flex items-center justify-between gap-gutter-xs pt-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface truncate">
                  Trishit (You)
                </span>
                <Icon
                  name={micOn ? 'mic' : 'mic_off'}
                  size={16}
                  className={micOn ? 'text-online' : 'text-dark-error'}
                />
              </div>
            </article>

            {/* Participant tiles from the active call roster */}
            {roster.map((participant) => {
              const initials =
                participant.initials ??
                participant.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
              return (
                <article
                  key={participant.id}
                  className="relative rounded-xl bg-dark-surface-container clay-card p-gutter-md flex flex-col items-center justify-center gap-gutter-sm"
                >
                  <div className="relative">
                    {participant.avatar ? (
                      <SafeImage
                        src={participant.avatar}
                        alt={participant.name}
                        fallbackText={initials}
                        className={`rounded-full object-cover ring-2 ring-dark-secondary/60 ${
                          layoutMode === 'grid' || !sharing ? 'w-20 h-20' : 'w-16 h-16'
                        }`}
                      />
                    ) : (
                      <div
                        className={`rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center clay-pill ${
                          layoutMode === 'grid' || !sharing ? 'w-20 h-20' : 'w-16 h-16'
                        }`}
                      >
                        <span className="font-headline text-headline-md">{initials}</span>
                      </div>
                    )}
                  </div>
                  <div className="w-full flex items-center justify-between gap-gutter-xs pt-gutter-xs">
                    <span className="font-label text-label-md text-dark-on-surface truncate">
                      {participant.name}
                    </span>
                    <Icon name="mic" size={16} className="text-dark-secondary" />
                  </div>
                </article>
              );
            })}
          </div>

          {/* 3D Tactile Call Control Dock */}
          <div className="pt-gutter-sm border-t border-dark-outline-variant/50 flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="inline-flex flex-wrap items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-2xl bg-dark-surface-container-lowest clay-inset"
            >
              {/* Mic */}
              <button
                type="button"
                onClick={() => {
                  const next = !micOn;
                  setMicOn(next);
                  onMediaChange?.({ isMuted: !next });
                }}
                aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  micOn
                    ? 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                    : 'bg-dark-error-container text-dark-on-error-container clay-btn-danger'
                }`}
              >
                <Icon
                  name={micOn ? 'mic' : 'mic_off'}
                  size={18}
                  className={micOn ? 'text-online' : ''}
                />
                <span className="font-label text-label-md">
                  {micOn ? 'Mic On' : 'Muted'}
                </span>
              </button>

              {/* Camera */}
              <button
                type="button"
                onClick={() => {
                  const next = !camOn;
                  setCamOn(next);
                  onMediaChange?.({ isCameraOn: next });
                }}
                aria-label={camOn ? 'Turn off camera' : 'Turn on camera'}
                className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high transition-colors whitespace-nowrap shrink-0"
              >
                <Icon
                  name={camOn ? 'videocam' : 'videocam_off'}
                  size={18}
                  className={camOn ? 'text-dark-primary' : 'text-dark-error'}
                />
                <span className="font-label text-label-md">
                  {camOn ? 'Camera' : 'Cam Off'}
                </span>
              </button>

              {/* Active Screen Share */}
              <button
                type="button"
                onClick={() => {
                  const next = !sharing;
                  setSharing(next);
                  onMediaChange?.({ isScreenSharing: next });
                }}
                aria-label={sharing ? 'Stop screen sharing' : 'Start screen sharing'}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-xl transition-opacity whitespace-nowrap shrink-0 ${
                  sharing
                    ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <Icon name={sharing ? 'stop_screen_share' : 'screen_share'} size={18} />
                <span className="font-label text-label-md">
                  {sharing ? 'Sharing' : 'Share Screen'}
                </span>
              </button>

              {/* Reactions */}
              <button
                type="button"
                onClick={() => onShowToast('Sent squad hype reaction to call!')}
                aria-label="Send reaction"
                className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="sentiment_satisfied" size={18} />
              </button>

              {/* Record */}
              <button
                type="button"
                onClick={() => {
                  setRecording((r) => !r);
                  onShowToast(
                    recording
                      ? 'Saved call replay to Replay Vault (1080p 60fps).'
                      : 'Started 60fps cloud call recording.'
                  );
                }}
                aria-label="Record session"
                className={`w-10 h-10 rounded-xl bg-dark-surface-container clay-pill flex items-center justify-center transition-colors ${
                  recording ? 'text-dark-error ring-1 ring-dark-error/60' : 'text-dark-on-surface-variant hover:text-dark-error'
                }`}
              >
                <Icon name="radio_button_checked" size={18} filled />
              </button>

              {/* Audio/Video Settings */}
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="Call settings"
                className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
              >
                <Icon name="tune" size={18} />
              </button>

              {/* Leave Call */}
              <button
                type="button"
                onClick={onEndCall}
                aria-label="Leave call"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-xl bg-dark-error-container text-dark-on-error-container clay-btn-danger hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              >
                <Icon name="call_end" size={18} />
                <span className="font-label text-label-md">Leave</span>
              </button>
            </motion.div>
          </div>
        </section>
      </MotionMain>

      {/* 3. FULL-HEIGHT RIGHT SIDEBAR — LIVE CALL CHAT & PARTICIPANTS */}
      <MotionAside
        aria-label="Live call chat and participants"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          {/* Sidebar Header */}
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">Call Room</h2>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill">
              <span className="font-label text-label-sm text-dark-tertiary tabular-nums">
                {roster.length + 1} Active
              </span>
            </span>
          </div>

          {/* Tabs: Call Chat / Participants */}
          <div className="grid grid-cols-2 gap-gutter-xs p-1 rounded-xl bg-dark-surface-container-lowest clay-inset">
            <button
              type="button"
              onClick={() => setRightTab('chat')}
              className={`py-1.5 rounded-lg text-center transition-colors ${
                rightTab === 'chat'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="font-label text-label-md">Call Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('people')}
              className={`py-1.5 rounded-lg text-center transition-colors ${
                rightTab === 'people'
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <span className="font-label text-label-md tabular-nums">
                People ({roster.length + 1})
              </span>
            </button>
          </div>

          {/* In-Call Quick Roster Card */}
          <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                In Call
              </span>
              <span className="font-label text-label-sm text-dark-secondary">
                {isVideoCall ? 'Voice + Video' : 'Voice only'}
              </span>
            </div>
            <ul className="flex flex-col gap-gutter-xs">
              <li className="flex items-center justify-between py-1">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <SafeImage
                    src={userAvatar}
                    alt={userSettings.displayName}
                    fallbackText="TK"
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                  />
                  <span className="font-label text-label-md text-dark-on-surface truncate">
                    {userSettings.displayName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-dark-secondary shrink-0">
                  {sharing && <Icon name="screen_share" size={15} />}
                  <Icon
                    name={micOn ? 'mic' : 'mic_off'}
                    size={15}
                    className={micOn ? 'text-online' : 'text-dark-error'}
                  />
                </div>
              </li>
              {roster.map((participant) => {
                const initials =
                  participant.initials ??
                  participant.name
                    .split(' ')
                    .map((part) => part[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                return (
                  <li key={participant.id} className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      {participant.avatar ? (
                        <SafeImage
                          src={participant.avatar}
                          alt={participant.name}
                          fallbackText={initials}
                          className="w-7 h-7 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                          <span className="font-label text-label-sm">{initials}</span>
                        </div>
                      )}
                      <span className="font-label text-label-md text-dark-on-surface truncate">
                        {participant.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-dark-on-surface-variant shrink-0">
                      <Icon
                        name={isVideoCall ? 'videocam' : 'headphones'}
                        size={15}
                        className="text-dark-primary"
                      />
                      <Icon name="mic" size={15} className="text-dark-secondary" />
                    </div>
                  </li>
                );
              })}
            </ul>
          </article>

          {/* Live Call Messages */}
          {rightTab === 'chat' ? (
            <div className="flex flex-col gap-gutter-md">
              <h3 className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant px-gutter-xs">
                Live Messages
              </h3>

              {visibleMessages.map((msg) => (
                <article key={msg.id} className="flex items-start gap-gutter-sm">
                  {msg.avatar ? (
                    <SafeImage
                      src={msg.avatar}
                      alt={msg.authorName}
                      fallbackText={msg.authorName.slice(0, 2).toUpperCase()}
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                      <span className="font-label text-label-sm">{msg.initials || 'MN'}</span>
                    </div>
                  )}
                  <div className="p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-gutter-xs">
                      <span className="font-label text-label-md text-dark-on-surface truncate">
                        {msg.authorName}
                      </span>
                      <time className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums shrink-0">
                        {msg.timestamp}
                      </time>
                    </div>
                    <p className="font-body text-body-sm text-dark-on-surface-variant mt-0.5">
                      {msg.text}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
              <span className="font-label text-label-md text-dark-on-surface">
                Relay Health · AP-South-1
              </span>
              <span className="font-mono text-mono-sm text-dark-tertiary tabular-nums">
                14 ms RTT · 0.0% Packet Loss
              </span>
              <button
                type="button"
                onClick={() => onShowToast('Copied call invite link to clipboard!')}
                className="w-full py-gutter-xs rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-md"
              >
                Copy Invite Link
              </button>
            </div>
          )}
        </div>

        {/* Quick Call Chat Composer */}
        <div className="pt-gutter-sm border-t border-dark-outline-variant/50">
          <form
            onSubmit={handleSendCallMessage}
            className="flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Message in call..."
              aria-label="Message in call"
              className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
            />
            <button
              type="button"
              onClick={() => {
                setCallMessages((prev) => [
                  ...prev,
                  {
                    id: `cm-${Date.now()}`,
                    authorName: userSettings.displayName,
                    avatar: userAvatar,
                    timestamp: 'Now',
                    text: 'LFG! Clean play!',
                  },
                ]);
              }}
              aria-label="Insert emoji"
              className="w-8 h-8 rounded-lg hover:bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center shrink-0 transition-colors"
            >
              <Icon name="sentiment_satisfied" size={18} />
            </button>
            <button
              type="submit"
              aria-label="Send call message"
              className="w-8 h-8 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center shrink-0 transition-opacity"
            >
              <Icon name="send" size={16} />
            </button>
          </form>
        </div>
      </MotionAside>
    </>
  );
};
