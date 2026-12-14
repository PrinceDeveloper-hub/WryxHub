import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { IMAGES, INITIAL_MUSIC_LISTENERS } from '../data/mockData';
import {
  MusicEqPreset,
  MusicRepeatMode,
  MusicTrack,
  MusicVibe,
  UserSettings,
  WorkspaceScreen,
} from '../types';
import { resolveCustomImage } from '../utils/imageLogic';
import {
  MusicFilterTab,
  filterMusicTracks,
  formatTrackDuration,
  isValidAudioUrl,
} from '../utils/musicLogic';
import { ChangeableImage } from '../components/ChangeableImage';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';

interface MusicViewProps {
  tracks: MusicTrack[];
  activeTrack: MusicTrack;
  isPlaying: boolean;
  currentTimeSec: number;
  queueIds: string[];
  shuffle: boolean;
  repeat: MusicRepeatMode;
  volume: number;
  muted: boolean;
  eqPreset: MusicEqPreset;
  squadSync: boolean;
  activeZoneName: string;
  userSettings: UserSettings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onSelectTrack: (trackId: string, autoPlay?: boolean) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onChangeEq: (preset: MusicEqPreset) => void;
  onToggleSquadSync: () => void;
  onToggleLike: (trackId: string) => void;
  onToggleQueue: (trackId: string) => void;
  onClearQueue: () => void;
  onAddTrack: (payload: {
    title: string;
    artist: string;
    vibe: MusicVibe;
    audioUrl?: string;
    durationSec?: number;
  }) => void;
  onChangeTrackCover: (trackId: string) => void;
  onShareTrackToZone: (track: MusicTrack) => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}

const VIBE_LABELS: Record<MusicVibe, { label: string; badgeClass: string; icon: string }> = {
  lofi: {
    label: 'Lo-Fi Focus',
    badgeClass: 'bg-dark-primary-container text-dark-on-primary-container',
    icon: 'headphones',
  },
  synthwave: {
    label: 'Cyber Synth',
    badgeClass: 'bg-dark-secondary-container text-dark-on-secondary-container',
    icon: 'graphic_eq',
  },
  raid: {
    label: 'Raid Hype',
    badgeClass: 'bg-dark-error-container text-dark-on-error-container',
    icon: 'bolt',
  },
  ambient: {
    label: 'Ambient',
    badgeClass: 'bg-dark-tertiary-container text-dark-on-tertiary-container',
    icon: 'auto_awesome',
  },
};

const EQ_OPTIONS: { id: MusicEqPreset; label: string; bars: number[] }[] = [
  { id: 'flat', label: 'Studio Flat', bars: [52, 54, 52, 54, 52] },
  { id: 'bass', label: 'Bass Boost', bars: [88, 74, 48, 52, 58] },
  { id: 'vocal', label: 'Vocal Clear', bars: [38, 56, 82, 76, 62] },
  { id: 'lofi', label: 'Night Lo-Fi', bars: [68, 60, 46, 34, 24] },
];

const VISUALIZER_BASE = [34, 62, 48, 84, 56, 92, 68, 44, 78, 54, 88, 60, 42, 72, 50, 38];

export const MusicView: React.FC<MusicViewProps> = ({
  tracks,
  activeTrack,
  isPlaying,
  currentTimeSec,
  queueIds,
  shuffle,
  repeat,
  volume,
  muted,
  eqPreset,
  squadSync,
  activeZoneName,
  userSettings,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onSelectTrack,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onChangeEq,
  onToggleSquadSync,
  onToggleLike,
  onToggleQueue,
  onClearQueue,
  onAddTrack,
  onChangeTrackCover,
  onShareTrackToZone,
  onStartMeeting,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<MusicFilterTab>('all');
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newVibe, setNewVibe] = useState<MusicVibe>('lofi');
  const [newAudioUrl, setNewAudioUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploadedDuration, setUploadedDuration] = useState<number | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const userAvatar = resolveCustomImage(userSettings.avatarUrl, IMAGES.avatarTrishit);
  const filteredTracks = filterMusicTracks(tracks, filter, searchQuery);
  const queuedTracks = queueIds
    .map((id) => tracks.find((t) => t.id === id))
    .filter((t): t is MusicTrack => Boolean(t));

  const progressPct = Math.min(
    100,
    Math.max(0, (currentTimeSec / Math.max(1, activeTrack.durationSec)) * 100)
  );
  const activeVibeMeta = VIBE_LABELS[activeTrack.vibe];

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeek(Math.round(ratio * activeTrack.durationSec));
  };

  const handleAudioFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    // Release the previous preview blob so repeated picks do not leak memory.
    if (newAudioUrl.startsWith('blob:')) URL.revokeObjectURL(newAudioUrl);
    const objectUrl = URL.createObjectURL(file);
    setNewAudioUrl(objectUrl);
    setUploadedFileName(file.name);
    if (!newTitle.trim()) {
      setNewTitle(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
    const probe = new Audio(objectUrl);
    probe.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(probe.duration) && probe.duration > 1) {
        setUploadedDuration(Math.round(probe.duration));
      }
    });
  };

  const handleCreateTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('Please enter a track title.');
      return;
    }
    if (newAudioUrl.trim() && !isValidAudioUrl(newAudioUrl)) {
      setFormError('Enter a valid https:// audio URL or upload a local audio file.');
      return;
    }
    onAddTrack({
      title: newTitle.trim(),
      artist: newArtist.trim() || userSettings.displayName,
      vibe: newVibe,
      audioUrl: newAudioUrl.trim() || undefined,
      durationSec: uploadedDuration,
    });
    setNewTitle('');
    setNewArtist('');
    setNewAudioUrl('');
    setUploadedFileName('');
    setUploadedDuration(undefined);
    setFormError(null);
    setAddFormOpen(false);
  };

  return (
    <>
      {/* 2. CENTER MAIN WORKSPACE — MUSIC LOUNGE */}
      <MotionMain className="flex flex-col gap-gutter-md min-w-0">
        <TopHeader
          searchPlaceholder="Search tracks, artists, albums, or vibes..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        {/* Vibe / Playlist Filter Row */}
        <div className="rounded-2xl bg-dark-surface-container-low clay-card px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div
            className="flex items-center gap-gutter-xs overflow-x-auto"
            role="tablist"
            aria-label="Music playlist filters"
          >
            {(
              [
                { id: 'all', label: 'All Tracks', icon: 'library_music', color: '' },
                { id: 'lofi', label: 'Lo-Fi Focus', icon: 'headphones', color: 'text-dark-primary' },
                { id: 'synthwave', label: 'Cyber Synth', icon: 'graphic_eq', color: 'text-dark-secondary' },
                { id: 'raid', label: 'Raid Hype', icon: 'bolt', color: 'text-dark-error' },
                { id: 'ambient', label: 'Ambient', icon: 'auto_awesome', color: 'text-dark-tertiary' },
                { id: 'favorites', label: 'Favorites', icon: 'favorite', color: 'text-dark-primary' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full shrink-0 whitespace-nowrap transition-colors ${
                  filter === tab.id
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:bg-dark-surface-container-high hover:text-dark-on-surface'
                }`}
              >
                <Icon
                  name={tab.icon}
                  size={15}
                  className={filter === tab.id ? '' : tab.color}
                />
                <span className="font-label text-label-md">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAddFormOpen((prev) => !prev)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90 transition-opacity shrink-0 whitespace-nowrap"
          >
            <Icon name={addFormOpen ? 'close' : 'add_circle'} size={16} />
            <span className="font-label text-label-md">
              {addFormOpen ? 'Close Form' : 'Add Track'}
            </span>
          </button>
        </div>

        {/* Main Music Lounge Panel */}
        <section
          aria-label="Squad Music Lounge and player"
          className="flex-1 flex flex-col gap-gutter-md rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
        >
          {/* Optional Add Custom Track / Upload Audio Drawer */}
          <AnimatePresence initial={false}>
            {addFormOpen && (
              <motion.form
                initial={{ opacity: 0, height: 0, y: -8 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -8 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                onSubmit={handleCreateTrack}
                className="overflow-hidden rounded-2xl bg-dark-surface-container clay-card p-gutter-md flex flex-col gap-gutter-md border border-dark-secondary/35"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-title text-title-md text-dark-on-surface">
                      Add Track to Music Lounge
                    </h2>
                    <p className="font-body text-body-sm text-dark-on-surface-variant">
                      Upload a local MP3/WAV/OGG file, paste an audio URL, or add a built-in synth mix.
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioFilePick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-xl bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-surface-container-highest transition-colors shrink-0"
                  >
                    <Icon name="upload_file" size={16} />
                    <span className="font-label text-label-md">Upload Audio</span>
                  </button>
                </div>

                {uploadedFileName && (
                  <div className="px-gutter-md py-1.5 rounded-xl bg-dark-tertiary-container/30 text-dark-tertiary font-mono text-mono-sm flex items-center justify-between gap-2">
                    <span className="truncate">Loaded audio file: {uploadedFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedFileName('');
                        setNewAudioUrl('');
                        setUploadedDuration(undefined);
                      }}
                      className="text-dark-on-surface-variant hover:text-dark-on-surface"
                    >
                      Clear
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="music-track-title"
                      className="font-label text-label-sm text-dark-on-surface"
                    >
                      Track Title
                    </label>
                    <input
                      id="music-track-title"
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="e.g. Late Night Grind"
                      className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="music-track-artist"
                      className="font-label text-label-sm text-dark-on-surface"
                    >
                      Artist
                    </label>
                    <input
                      id="music-track-artist"
                      type="text"
                      value={newArtist}
                      onChange={(e) => setNewArtist(e.target.value)}
                      placeholder={userSettings.displayName}
                      className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="music-track-vibe"
                      className="font-label text-label-sm text-dark-on-surface"
                    >
                      Vibe Playlist
                    </label>
                    <select
                      id="music-track-vibe"
                      value={newVibe}
                      onChange={(e) => setNewVibe(e.target.value as MusicVibe)}
                      className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    >
                      <option value="lofi">Lo-Fi Focus</option>
                      <option value="synthwave">Cyber Synth</option>
                      <option value="raid">Raid Hype</option>
                      <option value="ambient">Ambient</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-sm">
                  <div className="flex-1 flex flex-col gap-1">
                    <label
                      htmlFor="music-track-url"
                      className="font-label text-label-sm text-dark-on-surface"
                    >
                      Audio Stream URL (optional — uses Wryx Synth Engine if blank)
                    </label>
                    <input
                      id="music-track-url"
                      type="text"
                      value={uploadedFileName ? '' : newAudioUrl}
                      onChange={(e) => {
                        setUploadedFileName('');
                        setNewAudioUrl(e.target.value);
                      }}
                      placeholder="https://example.com/audio.mp3"
                      className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-mono text-mono-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 font-label text-label-md whitespace-nowrap shrink-0"
                  >
                    Add &amp; Play
                  </button>
                </div>

                {formError && (
                  <p className="font-body text-body-sm text-dark-error">{formError}</p>
                )}
              </motion.form>
            )}
          </AnimatePresence>

          {/* Now Playing 3D Stage */}
          <article className="rounded-2xl bg-gradient-to-r from-sky-pastel via-lavender-glow to-lilac-pastel clay-card p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-gutter-lg">
              {/* Changeable Square Album Cover */}
              <ChangeableImage
                src={activeTrack.coverImage}
                alt={`${activeTrack.title} album cover`}
                fallbackIcon="music_note"
                editLabel={`Change ${activeTrack.title} album cover`}
                buttonPosition="bottom-right"
                compact
                wrapperClassName="w-36 h-36 rounded-2xl overflow-hidden shrink-0 clay-card ring-2 ring-dark-primary/40"
                className="w-full h-full object-cover"
                onEdit={() => onChangeTrackCover(activeTrack.id)}
              />

              <div className="flex-1 min-w-0 flex flex-col gap-gutter-sm w-full">
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                  <div className="flex items-center gap-gutter-xs flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full ${activeVibeMeta.badgeClass}`}
                    >
                      <Icon name={activeVibeMeta.icon} size={13} />
                      <span className="font-label text-label-sm">{activeVibeMeta.label}</span>
                    </span>
                    <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container-lowest/80 text-dark-secondary font-mono text-mono-sm tabular-nums">
                      {activeTrack.bpm} BPM
                    </span>
                    {squadSync && (
                      <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container">
                        <span className="w-1.5 h-1.5 rounded-full bg-online" />
                        <span className="font-label text-label-sm">Squad Synced</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onShareTrackToZone(activeTrack)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-1 rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest transition-colors shrink-0"
                  >
                    <Icon name="share" size={15} className="text-dark-secondary" />
                    <span className="font-label text-label-sm whitespace-nowrap">
                      Share to #{activeZoneName}
                    </span>
                  </button>
                </div>

                <div>
                  <h1 className="font-headline text-headline-lg text-dark-on-surface truncate">
                    {activeTrack.title}
                  </h1>
                  <p className="font-body text-body-md text-dark-on-surface-variant truncate">
                    {activeTrack.artist} · {activeTrack.album}
                  </p>
                </div>

                {/* Live Animated Spectrum Visualizer */}
                <div
                  aria-hidden="true"
                  className="h-10 px-gutter-md rounded-xl bg-dark-surface-container-lowest/75 clay-inset flex items-end justify-between gap-1.5 py-2"
                >
                  {VISUALIZER_BASE.map((baseHeight, idx) => (
                    <motion.span
                      key={idx}
                      initial={{ height: `${Math.max(24, Math.round(baseHeight * 0.58))}%` }}
                      animate={
                        isPlaying
                          ? {
                              height: [
                                `${Math.max(22, Math.round(baseHeight * 0.5))}%`,
                                `${Math.min(100, baseHeight + (idx % 3) * 8)}%`,
                                `${Math.max(28, Math.round(baseHeight * 0.65))}%`,
                              ],
                            }
                          : { height: `${Math.max(24, Math.round(baseHeight * 0.52))}%` }
                      }
                      transition={
                        isPlaying
                          ? {
                              repeat: Infinity,
                              repeatType: 'mirror',
                              duration: 0.45 + (idx % 5) * 0.14,
                              ease: 'easeInOut',
                            }
                          : { duration: 0.25 }
                      }
                      className={`flex-1 rounded-full ${
                        idx % 3 === 0
                          ? 'bg-dark-primary-container'
                          : idx % 3 === 1
                          ? 'bg-dark-secondary'
                          : 'bg-dark-tertiary'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Seekable Timeline Scrubber */}
            <div className="flex items-center gap-gutter-md">
              <span className="font-mono text-mono-sm text-dark-secondary tabular-nums w-10">
                {formatTrackDuration(currentTimeSec)}
              </span>
              <div
                role="slider"
                aria-label="Music playback progress"
                aria-valuemin={0}
                aria-valuemax={activeTrack.durationSec}
                aria-valuenow={Math.floor(currentTimeSec)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                  e.preventDefault();
                  const step = e.shiftKey ? 15 : 5;
                  const next =
                    e.key === 'Home'
                      ? 0
                      : e.key === 'End'
                      ? activeTrack.durationSec
                      : currentTimeSec + (e.key === 'ArrowRight' ? step : -step);
                  onSeek(Math.max(0, Math.min(activeTrack.durationSec, next)));
                }}
                onClick={handleTimelineClick}
                className="relative flex-1 h-3 rounded-full bg-dark-surface-container-lowest clay-inset overflow-hidden cursor-pointer"
              >
                <div
                  style={{ width: `${progressPct}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-dark-primary-container via-dark-secondary to-dark-tertiary transition-all duration-150"
                />
              </div>
              <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums w-10 text-right">
                {formatTrackDuration(activeTrack.durationSec)}
              </span>
            </div>

            {/* Transport & Volume Control Dock */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-xs border-t border-dark-outline-variant/40">
              {/* Left: Like & Queue */}
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => onToggleLike(activeTrack.id)}
                  aria-label={activeTrack.liked ? 'Remove from favorites' : 'Add to favorites'}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                    activeTrack.liked
                      ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-primary'
                  }`}
                >
                  <Icon name="favorite" size={18} filled={activeTrack.liked} />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleQueue(activeTrack.id)}
                  aria-label={
                    queueIds.includes(activeTrack.id)
                      ? 'Remove current track from queue'
                      : 'Add current track to queue'
                  }
                  className={`inline-flex items-center gap-1 px-gutter-sm h-10 rounded-xl transition-colors ${
                    queueIds.includes(activeTrack.id)
                      ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary'
                  }`}
                >
                  <Icon name="queue_music" size={18} />
                  <span className="font-label text-label-sm hidden sm:inline">
                    {queueIds.includes(activeTrack.id) ? 'Queued' : 'Queue'}
                  </span>
                </button>
              </div>

              {/* Center: Shuffle, Prev, Play/Pause, Next, Repeat */}
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label="Toggle shuffle"
                  aria-pressed={shuffle}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    shuffle
                      ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  <Icon name="shuffle" size={18} />
                </button>

                <button
                  type="button"
                  onClick={onPrevTrack}
                  aria-label="Previous track"
                  className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high flex items-center justify-center transition-colors"
                >
                  <Icon name="skip_previous" size={22} filled />
                </button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause music' : 'Play music'}
                  className="w-12 h-12 rounded-2xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95 flex items-center justify-center transition-opacity"
                >
                  <Icon name={isPlaying ? 'pause' : 'play_arrow'} size={26} filled />
                </motion.button>

                <button
                  type="button"
                  onClick={onNextTrack}
                  aria-label="Next track"
                  className="w-10 h-10 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface hover:bg-dark-surface-container-high flex items-center justify-center transition-colors"
                >
                  <Icon name="skip_next" size={22} filled />
                </button>

                <button
                  type="button"
                  onClick={onCycleRepeat}
                  aria-label={`Repeat mode: ${repeat}`}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    repeat !== 'off'
                      ? 'bg-dark-secondary-container text-dark-on-secondary-container clay-pill'
                      : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  <Icon name={repeat === 'one' ? 'repeat_one' : 'repeat'} size={18} />
                </button>
              </div>

              {/* Right: Volume Slider */}
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="w-9 h-9 rounded-xl bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-secondary flex items-center justify-center transition-colors"
                >
                  <Icon
                    name={muted || volume === 0 ? 'volume_off' : volume < 0.5 ? 'volume_down' : 'volume_up'}
                    size={18}
                  />
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={muted ? 0 : Math.round(volume * 100)}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                  aria-label="Music volume"
                  className="w-24 accent-violet-500 cursor-pointer"
                />
              </div>
            </div>
          </article>

          {/* Track Library List */}
          <div className="flex items-center justify-between pt-gutter-xs">
            <div className="flex items-center gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-dark-on-surface">
                Squad Track Library
              </h2>
              <span className="px-gutter-sm py-0.5 rounded-full bg-dark-surface-container clay-pill">
                <span className="font-mono text-mono-sm text-dark-secondary tabular-nums">
                  {filteredTracks.length} Tracks
                </span>
              </span>
            </div>
            <span className="font-body text-body-sm text-dark-on-surface-variant">
              Click any track to play live
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {filteredTracks.length === 0 ? (
              <div className="p-gutter-xl rounded-2xl bg-dark-surface-container clay-card text-center flex flex-col items-center gap-gutter-xs">
                <Icon name="music_off" size={28} className="text-dark-secondary" />
                <p className="font-title text-title-md text-dark-on-surface">
                  No matching tracks found
                </p>
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Try another vibe filter or click Add Track to upload your own audio.
                </p>
              </div>
            ) : (
              filteredTracks.map((track) => {
                const isCurrent = track.id === activeTrack.id;
                const isQueued = queueIds.includes(track.id);
                const vibeMeta = VIBE_LABELS[track.vibe];
                return (
                  <motion.article
                    key={track.id}
                    whileHover={{ y: -1 }}
                    onClick={() => onSelectTrack(track.id, true)}
                    className={`p-gutter-sm rounded-2xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-md cursor-pointer transition-all ${
                      isCurrent
                        ? 'ring-2 ring-dark-primary/75 bg-dark-surface-container-high/80'
                        : 'hover:bg-dark-surface-container-high/60'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-md min-w-0 flex-1">
                      <div className="relative shrink-0">
                        <SafeImage
                          src={track.coverImage}
                          alt={`${track.title} cover`}
                          fallbackIcon="music_note"
                          className="w-12 h-12 rounded-xl object-cover"
                        />
                        {isCurrent && (
                          <span className="absolute inset-0 rounded-xl bg-black/45 flex items-center justify-center text-dark-secondary">
                            <Icon
                              name={isPlaying ? 'graphic_eq' : 'pause'}
                              size={20}
                            />
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-gutter-xs">
                          <h3 className="font-title text-title-md text-dark-on-surface truncate">
                            {track.title}
                          </h3>
                          {track.isCustom && (
                            <span className="px-1.5 py-0.5 rounded-md bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm shrink-0">
                              Custom
                            </span>
                          )}
                        </div>
                        <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                          {track.artist} · {vibeMeta.label} · Added by {track.addedBy}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-gutter-xs shrink-0">
                      <span className="hidden sm:inline font-mono text-mono-sm text-dark-on-surface-variant tabular-nums mr-1">
                        {formatTrackDuration(track.durationSec)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleQueue(track.id);
                        }}
                        aria-label={isQueued ? `Remove ${track.title} from queue` : `Queue ${track.title}`}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                          isQueued
                            ? 'bg-dark-secondary-container text-dark-on-secondary-container'
                            : 'bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-secondary'
                        }`}
                      >
                        <Icon name={isQueued ? 'playlist_add_check' : 'playlist_add'} size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleLike(track.id);
                        }}
                        aria-label={track.liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                          track.liked
                            ? 'text-dark-primary bg-dark-primary-container/25'
                            : 'bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-primary'
                        }`}
                      >
                        <Icon name="favorite" size={16} filled={track.liked} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isCurrent) {
                            onTogglePlay();
                          } else {
                            onSelectTrack(track.id, true);
                          }
                        }}
                        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                          isCurrent
                            ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                            : 'bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-primary-container hover:text-dark-on-primary-container'
                        }`}
                      >
                        <Icon
                          name={isCurrent && isPlaying ? 'pause' : 'play_arrow'}
                          size={18}
                          filled
                        />
                      </button>
                    </div>
                  </motion.article>
                );
              })
            )}
          </div>
        </section>
      </MotionMain>

      {/* 3. RIGHT SIDEBAR — SQUAD LISTENING ROOM, QUEUE & EQ */}
      <MotionAside
        aria-label="Squad listening room, queue, and equalizer"
        className="flex flex-col justify-start gap-gutter-lg rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-lg"
      >
        <div className="flex flex-col gap-gutter-lg">
          {/* Squad Sync Header */}
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-headline-md text-dark-on-surface">
              Listening Room
            </h2>
            <button
              type="button"
              onClick={onToggleSquadSync}
              className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm transition-colors ${
                squadSync
                  ? 'bg-dark-tertiary-container text-dark-on-tertiary-container'
                  : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant'
              }`}
            >
              {squadSync ? 'Live Sync ON' : 'Solo Mode'}
            </button>
          </div>

          {/* Active Listeners */}
          <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                In Lounge
              </span>
              <span className="font-mono text-mono-sm text-online tabular-nums">
                {squadSync ? '4 Listening' : '1 Listening'}
              </span>
            </div>

            <ul className="flex flex-col gap-gutter-xs">
              <li className="flex items-center justify-between py-1">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div className="relative shrink-0">
                    <SafeImage
                      src={userAvatar}
                      alt={userSettings.displayName}
                      fallbackText="TK"
                      className="w-8 h-8 rounded-full object-cover ring-2 ring-dark-primary/60"
                    />
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-online ring-2 ring-dark-surface-container" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-md text-dark-on-surface truncate">
                      {userSettings.displayName}
                    </span>
                    <span className="font-body text-body-sm text-dark-primary">
                      Room DJ · Host
                    </span>
                  </div>
                </div>
                <Icon
                  name={isPlaying ? 'graphic_eq' : 'headphones'}
                  size={16}
                  className="text-dark-secondary shrink-0"
                />
              </li>

              {squadSync &&
                INITIAL_MUSIC_LISTENERS.map((listener) => (
                  <li key={listener.id} className="flex items-center justify-between py-1">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      {listener.avatar ? (
                        <SafeImage
                          src={listener.avatar}
                          alt={listener.name}
                          fallbackText={listener.name.slice(0, 2).toUpperCase()}
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center shrink-0 font-label text-label-sm">
                          {listener.initials}
                        </div>
                      )}
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-md text-dark-on-surface truncate">
                          {listener.name}
                        </span>
                        <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                          {listener.role}
                        </span>
                      </div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-online shrink-0" />
                  </li>
                ))}
            </ul>
          </article>

          {/* Up Next Queue */}
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between px-gutter-xs">
              <h3 className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
                Up Next Queue
              </h3>
              {queuedTracks.length > 0 ? (
                <button
                  type="button"
                  onClick={onClearQueue}
                  className="font-label text-label-sm text-dark-secondary hover:underline"
                >
                  Clear ({queuedTracks.length})
                </button>
              ) : (
                <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                  Auto-play
                </span>
              )}
            </div>

            {queuedTracks.length === 0 ? (
              <div className="p-gutter-md rounded-2xl bg-dark-surface-container-lowest clay-inset text-center">
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Queue is empty — click the playlist icon on any track to line it up next.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-gutter-xs max-h-48 overflow-y-auto pr-1">
                {queuedTracks.map((qt) => (
                  <li
                    key={qt.id}
                    className="p-gutter-xs rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTrack(qt.id, true)}
                      className="flex items-center gap-gutter-sm min-w-0 flex-1 text-left"
                    >
                      <SafeImage
                        src={qt.coverImage}
                        alt={qt.title}
                        fallbackIcon="music_note"
                        className="w-9 h-9 rounded-lg object-cover shrink-0"
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-md text-dark-on-surface truncate">
                          {qt.title}
                        </span>
                        <span className="font-mono text-mono-sm text-dark-on-surface-variant truncate">
                          {qt.artist}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleQueue(qt.id)}
                      aria-label={`Remove ${qt.title} from queue`}
                      className="w-7 h-7 rounded-lg hover:bg-dark-surface-container-high text-dark-on-surface-variant hover:text-dark-error flex items-center justify-center shrink-0"
                    >
                      <Icon name="close" size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Live Web Audio Equalizer Presets */}
        <article className="p-gutter-md rounded-2xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md uppercase tracking-wider text-dark-on-surface-variant">
              Audio Equalizer
            </span>
            <span className="font-mono text-mono-sm text-dark-secondary uppercase">
              {eqPreset}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-gutter-xs">
            {EQ_OPTIONS.map((opt) => {
              const active = eqPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeEq(opt.id)}
                  className={`p-gutter-xs rounded-xl flex items-center justify-between gap-gutter-xs transition-colors ${
                    active
                      ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                      : 'bg-dark-surface-container-lowest clay-inset text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  <span className="font-label text-label-sm truncate">{opt.label}</span>
                  <span className="flex items-end gap-0.5 h-3 shrink-0" aria-hidden="true">
                    {opt.bars.map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}%` }}
                        className={`w-0.5 rounded-full ${
                          active ? 'bg-dark-on-primary-container' : 'bg-dark-secondary/70'
                        }`}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </article>
      </MotionAside>
    </>
  );
};
