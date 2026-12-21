import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ReplayClip, WorkspaceScreen } from '../types';
import { formatSeconds as formatTime } from '../utils/workspaceLogic';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface ReplayPlayerViewProps {
  clip: ReplayClip;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onToggleFire: (clipId: string) => void;
  onToggleSave: (clipId: string) => void;
  onAddNote: (clipId: string, timestampSec: number, timestampLabel: string, text: string) => void;
  onChangeThumbnail: (clipId: string) => void;
  onShowToast: (msg: string) => void;
}

export const ReplayPlayerView: React.FC<ReplayPlayerViewProps> = ({
  clip,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onStartMeeting,
  onNavigate,
  onToggleFire,
  onToggleSave,
  onAddNote,
  onChangeThumbnail,
  onShowToast,
}) => {
  const initialSec = clip.moments[1]?.timeSec ?? Math.floor(clip.durationSec * 0.57);
  const [currentSec, setCurrentSec] = useState<number>(initialSec);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    setCurrentSec(clip.moments[1]?.timeSec ?? Math.floor(clip.durationSec * 0.57));
    setIsPlaying(true);
  }, [clip.id, clip.durationSec, clip.moments]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      setCurrentSec((prev) => {
        const next = prev + speed;
        if (next >= clip.durationSec) {
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, speed, clip.durationSec]);

  const progressPct = Math.min(100, Math.max(0, (currentSec / clip.durationSec) * 100));
  const speedOptions = [1.0, 1.5, 2.0, 0.5];

  const handleCycleSpeed = () => {
    const idx = speedOptions.indexOf(speed);
    const next = speedOptions[(idx + 1) % speedOptions.length];
    setSpeed(next);
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setCurrentSec(Math.round(ratio * clip.durationSec));
  };

  const handlePostNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteDraft.trim()) return;
    onAddNote(clip.id, Math.floor(currentSec), formatTime(currentSec), noteDraft.trim());
    setNoteDraft('');
  };

  const filteredNotes = clip.notes.filter(
    (n) =>
      !searchQuery.trim() ||
      n.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.authorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      {/* 2. CENTER MAIN WORKSPACE â€” REPLAY PLAYER */}
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search streams, replays, or players..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('party')}
          onStartMeeting={onStartMeeting}
        />

        {/* Breadcrumb & Actions */}
        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('streams')}
              className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:bg-dark-surface-container-high whitespace-nowrap shrink-0"
            >
              <Icon name="arrow_back" size={16} />
              <span className="font-label text-label-md">Library</span>
            </button>
            <span className="font-title text-title-md text-dark-on-surface truncate">
              {clip.title}
            </span>
          </div>
          <div className="flex items-center gap-gutter-sm shrink-0">
            <button
              type="button"
              onClick={() =>
                onShowToast(`Clipped 30s highlight at ${formatTime(currentSec)} to Replay Vault!`)
              }
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high whitespace-nowrap shrink-0"
            >
              <Icon name="content_cut" size={16} className="text-dark-secondary" />
              <span className="font-label text-label-md">Create Clip</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onShowToast(`Share link copied for "${clip.title}" (${formatTime(currentSec)})`)
              }
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 whitespace-nowrap shrink-0"
            >
              <Icon name="share" size={16} />
              <span className="font-label text-label-md">Share</span>
            </button>
          </div>
        </div>

        {/* Video Stage & Timeline */}
        <section
          aria-label="Replay video player"
          className="flex-1 flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          <div
            onClick={() => setIsPlaying((prev) => !prev)}
            className="relative rounded-2xl bg-dark-surface-container-lowest clay-card overflow-hidden cursor-pointer group"
          >
            <SafeImage
              src={clip.thumbnail}
              alt={`${clip.title} replay frame`}
              fallbackIcon="movie"
              className="w-full h-[380px] object-cover"
            />
            <span className="absolute top-3 left-3 px-gutter-sm py-0.5 rounded-full bg-dark-primary-container text-dark-on-primary-container clay-pill">
              <span className="font-label text-label-sm">
                {clip.badgeLabel} Â· 1080p 60fps
              </span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChangeThumbnail(clip.id);
              }}
              aria-label={`Change ${clip.title} cover image`}
              className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-dark-surface-container-lowest/90 text-dark-on-surface hover:bg-dark-primary-container hover:text-dark-on-primary-container clay-pill border border-dark-outline-variant/50 transition-colors"
            >
              <Icon name="photo_camera" size={14} />
              <span className="font-label text-label-sm">Change Cover</span>
            </button>

            {!isPlaying && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute inset-0 bg-black/35 flex items-center justify-center"
              >
                <span className="w-16 h-16 rounded-2xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center">
                  <Icon name="play_arrow" size={32} filled />
                </span>
              </motion.div>
            )}
          </div>

          {/* Scrubbed 3D Timeline & Controls */}
          <div className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
            {/* Timeline Bar with Key Moment Markers */}
            <div className="flex items-center gap-gutter-md">
              <span className="font-mono text-mono-sm text-dark-secondary tabular-nums w-12">
                {formatTime(currentSec)}
              </span>
              <div
                role="slider"
                aria-label="Replay timeline"
                aria-valuemin={0}
                aria-valuemax={clip.durationSec}
                aria-valuenow={Math.floor(currentSec)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                  e.preventDefault();
                  const step = e.shiftKey ? 15 : 5;
                  const next =
                    e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                      ? clip.durationSec
                      : currentSec + (e.key === 'ArrowRight' ? step : -step);
                  setCurrentSec(Math.max(0, Math.min(clip.durationSec, next)));
                }}
                onClick={handleTimelineClick}
                className="relative flex-1 h-3 rounded-full bg-dark-surface-container-lowest clay-inset overflow-hidden cursor-pointer"
              >
                <div
                  style={{ width: `${progressPct}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-dark-primary-container to-dark-secondary-container transition-all duration-150"
                />
              </div>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums w-12 text-right">
                {clip.durationLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setCurrentSec((prev) => Math.max(0, prev - 10))}
                  aria-label="Rewind 10 seconds"
                  className="w-9 h-9 rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface flex items-center justify-center hover:text-dark-secondary transition-colors"
                >
                  <Icon name="replay_10" size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((prev) => !prev)}
                  aria-label={isPlaying ? 'Pause replay' : 'Play replay'}
                  className="w-10 h-10 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center hover:opacity-95 transition-opacity"
                >
                  <Icon name={isPlaying ? 'pause' : 'play_arrow'} size={20} filled />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentSec((prev) => Math.min(clip.durationSec, prev + 10))
                  }
                  aria-label="Forward 10 seconds"
                  className="w-9 h-9 rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface flex items-center justify-center hover:text-dark-secondary transition-colors"
                >
                  <Icon name="forward_10" size={18} />
                </button>
                <button
                  type="button"
                  onClick={handleCycleSpeed}
                  className="ml-gutter-xs px-gutter-sm py-1 rounded-lg bg-dark-surface-container-lowest clay-inset text-dark-secondary hover:bg-dark-surface-container-high transition-colors"
                >
                  <span className="font-mono text-mono-sm tabular-nums">
                    {speed.toFixed(1)}x
                  </span>
                </button>
              </div>

              {/* Moment Jump Chips */}
              <div className="flex items-center gap-gutter-xs flex-wrap">
                {clip.moments.map((m) => {
                  const isActiveMoment = Math.abs(currentSec - m.timeSec) < 20;
                  return (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => setCurrentSec(m.timeSec)}
                      className={`px-gutter-sm py-1 rounded-full transition-all whitespace-nowrap shrink-0 ${
                        isActiveMoment
                          ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                          : 'bg-dark-surface-container-high clay-pill text-dark-secondary hover:text-dark-on-surface'
                      }`}
                    >
                      <span className="font-mono text-mono-sm tabular-nums">
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Streamer Info Bar */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              {clip.authorAvatar ? (
                <SafeImage
                  src={clip.authorAvatar}
                  alt={clip.authorName}
                  fallbackText={clip.authorName.slice(0, 2).toUpperCase()}
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-dark-primary/60"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center ring-2 ring-dark-primary/60">
                  <span className="font-label text-label-sm">
                    {clip.authorInitials || 'MN'}
                  </span>
                </div>
              )}
              <div className="flex flex-col">
                <span className="font-title text-title-md text-dark-on-surface">
                  {clip.authorName}
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                  {clip.viewsLabel} Â· Recorded {clip.ageLabel} in {clip.zoneName}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => onToggleFire(clip.id)}
                className={`inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-full tabular-nums transition-all ${
                  clip.fired
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <Icon
                  name="local_fire_department"
                  size={16}
                  filled
                  className={clip.fired ? '' : 'text-dark-tertiary'}
                />
                <span className="font-label text-label-md">{clip.fires}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleSave(clip.id)}
                className={`inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-full tabular-nums transition-all ${
                  clip.saved
                    ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <Icon
                  name="bookmark"
                  size={16}
                  filled={clip.saved}
                  className={clip.saved ? '' : 'text-dark-secondary'}
                />
                <span className="font-label text-label-md">
                  {clip.saved ? 'Saved' : 'Save'}
                </span>
              </button>
            </div>
          </div>
        </section>
      </MotionMain>

      {/* 3. FULL-HEIGHT RIGHT SIDEBAR â€” TIMESTAMPED REACTIONS */}
      <MotionAside
        aria-label="Timestamped squad reactions"
        className="flex flex-col justify-between gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Squad Reactions
            </h2>
            <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill">
              <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                {clip.notes.length} Notes
              </span>
            </span>
          </div>

          <ul className="flex flex-col gap-gutter-sm">
            {filteredNotes.length === 0 ? (
              <li className="p-gutter-md rounded-xl bg-dark-surface-container clay-card text-center">
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  No timestamp notes yet. Jump in below!
                </p>
              </li>
            ) : (
              filteredNotes.map((note) => {
                const isNear = Math.abs(currentSec - note.timestampSec) < 20;
                return (
                  <li
                    key={note.id}
                    onClick={() => setCurrentSec(note.timestampSec)}
                    className={`p-gutter-sm rounded-xl bg-dark-surface-container clay-card flex items-start gap-gutter-sm cursor-pointer transition-all ${
                      note.highlight || isNear ? 'ring-1 ring-dark-primary/50' : ''
                    }`}
                  >
                    {note.authorAvatar ? (
                      <SafeImage
                        src={note.authorAvatar}
                        alt={note.authorName}
                        fallbackText={note.authorName.slice(0, 2).toUpperCase()}
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0">
                        <span className="font-label text-label-sm">
                          {note.authorInitials || note.authorName.slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                    )}
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-label text-label-md text-dark-on-surface truncate">
                          {note.authorName}
                        </span>
                        <span
                          className={`font-mono text-mono-sm tabular-nums shrink-0 ${
                            note.highlight || isNear
                              ? 'text-dark-primary'
                              : 'text-dark-secondary'
                          }`}
                        >
                          {note.timestampLabel}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-dark-on-surface-variant mt-0.5">
                        {note.text}
                      </p>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>

        <div className="pt-gutter-sm border-t border-dark-outline-variant/50">
          <form
            onSubmit={handlePostNote}
            className="flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset"
          >
            <span className="px-gutter-xs py-0.5 rounded bg-dark-surface-container font-mono text-mono-sm text-dark-secondary tabular-nums shrink-0">
              {formatTime(currentSec)}
            </span>
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Add timestamp note..."
              aria-label="Add timestamp note"
              className="flex-1 min-w-0 bg-transparent border-0 px-gutter-xs py-1.5 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
            />
            <button
              type="submit"
              aria-label="Post timestamp note"
              className="w-8 h-8 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0 hover:opacity-95"
            >
              <Icon name="send" size={16} />
            </button>
          </form>
        </div>
      </MotionAside>
    </>
  );
};
