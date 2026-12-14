import { useState } from 'react';
import { INITIAL_MAILS, MUSIC_TRACKS, USER_AVATAR, WALLPAPERS } from '../../data/initialData';
import { WallpaperKey } from '../../types/os';

export function WryxOSMailApp() {
  const [mails, setMails] = useState(INITIAL_MAILS);
  const [selectedId, setSelectedId] = useState(INITIAL_MAILS[0].id);
  const selected = mails.find((m) => m.id === selectedId) || mails[0];

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setMails((prev) => prev.map((m) => (m.id === id ? { ...m, unread: false } : m)));
  };

  return (
    <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
      <div className="w-full sm:w-64 p-gutter-md border-b sm:border-b-0 sm:border-r border-light-outline-variant/50 dark:border-dark-outline-variant/50 overflow-y-auto wryxos-scroll space-y-gutter-xs shrink-0">
        <div className="font-headline text-title-lg mb-gutter-sm">Inbox ({mails.length})</div>
        {mails.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => handleSelect(m.id)}
            className={`w-full text-left p-gutter-md rounded-lg border transition-colors ${
              selected.id === m.id
                ? 'bg-light-primary/10 border-light-primary dark:bg-dark-primary/15 dark:border-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant/40 dark:border-dark-outline-variant/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-lg truncate">{m.from}</span>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                {m.time}
              </span>
            </div>
            <div className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate mt-0.5">
              {m.sub}
            </div>
          </button>
        ))}
      </div>

      <div className="flex-1 p-gutter-lg overflow-y-auto wryxos-scroll space-y-gutter-md">
        <div>
          <div className="font-headline text-headline-md">{selected.sub}</div>
          <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
            From: {selected.from} &lt;{selected.email}&gt; • {selected.time}
          </div>
        </div>
        <p className="font-body text-body-lg leading-relaxed">{selected.body}</p>
      </div>
    </div>
  );
}

export function WryxOSCalendarApp() {
  const [selectedDay, setSelectedDay] = useState(14);
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const events: Record<number, string> = {
    14: 'WryxOS 2.6.1 Security Review — 2:00 PM',
    18: 'WryxOSKernel 6.12 Patch Sync — 10:30 AM',
    22: 'Enclave Key Audit — 4:00 PM',
  };

  return (
    <div className="flex-1 p-gutter-lg overflow-y-auto wryxos-scroll space-y-gutter-md">
      <div className="flex items-center justify-between">
        <div className="font-headline text-headline-md">December 2026</div>
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Dec {selectedDay}, 2026
        </span>
      </div>
      <div className="grid grid-cols-7 gap-gutter-xs text-center font-mono text-mono-sm tabular-nums">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <div
            key={d}
            className="py-1 text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            {d}
          </div>
        ))}
        {days.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setSelectedDay(d)}
            className={`py-2 rounded-DEFAULT transition-colors ${
              d === selectedDay
                ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-bold'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high'
            }`}
          >
            {d}
          </button>
        ))}
      </div>
      <div className="p-gutter-md rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/40 dark:border-dark-outline-variant/40">
        <div className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Schedule for Dec {selectedDay}
        </div>
        <div className="font-body text-body-md mt-1">
          {events[selectedDay] || 'No scheduled events.'}
        </div>
      </div>
    </div>
  );
}

interface WryxOSPhotosAppProps {
  onSelectWallpaper: (key: WallpaperKey) => void;
}

export function WryxOSPhotosApp({ onSelectWallpaper }: WryxOSPhotosAppProps) {
  const photos: { src: string; alt: string; wpKey?: WallpaperKey }[] = [
    { src: WALLPAPERS.geometric.src, alt: 'Violet Prism', wpKey: 'geometric' },
    { src: WALLPAPERS.cyber.src, alt: 'Cyber Horizon', wpKey: 'cyber' },
    { src: WALLPAPERS.aurora.src, alt: 'Aurora Glass', wpKey: 'aurora' },
    { src: USER_AVATAR, alt: 'Profile Studio' },
  ];

  return (
    <div className="flex-1 p-gutter-lg overflow-y-auto wryxos-scroll">
      <div className="font-headline text-title-lg mb-gutter-md">Wallpaper &amp; Studio Library</div>
      <div className="grid grid-cols-2 gap-gutter-md">
        {photos.map((p) => (
          <div
            key={p.alt}
            className="group relative rounded-lg overflow-hidden border border-light-outline-variant/40 dark:border-dark-outline-variant/40"
          >
            <img
              src={p.src}
              alt={p.alt}
              referrerPolicy="no-referrer"
              className="w-full h-36 object-cover"
            />
            <div className="p-gutter-xs bg-light-surface-container-low dark:bg-dark-surface-container flex items-center justify-between gap-2">
              <span className="font-label text-label-sm truncate">{p.alt}</span>
              {p.wpKey && (
                <button
                  type="button"
                  onClick={() => onSelectWallpaper(p.wpKey!)}
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline shrink-0"
                >
                  Set Wallpaper
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WryxOSMusicApp() {
  const [playing, setPlaying] = useState(false);
  const [trackIdx, setTrackIdx] = useState(0);
  const track = MUSIC_TRACKS[trackIdx];

  return (
    <div className="flex-1 p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md">
      <div className="w-24 h-24 rounded-xl bg-light-primary/15 dark:bg-cyber-neon/15 flex items-center justify-center">
        <span
          className={`material-symbols-outlined text-[42px] text-light-primary dark:text-cyber-neon ${
            playing ? 'animate-pulse' : ''
          }`}
        >
          graphic_eq
        </span>
      </div>
      <div>
        <div className="font-headline text-title-lg">
          {track.title} — {track.artist}
        </div>
        <div className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 tabular-nums">
          {playing ? 'Playing' : 'Paused'} • {track.duration}
        </div>
      </div>
      <div className="flex items-center gap-gutter-md">
        <button
          type="button"
          onClick={() => setTrackIdx((i) => (i + MUSIC_TRACKS.length - 1) % MUSIC_TRACKS.length)}
          aria-label="Previous track"
          className="p-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container hover:opacity-85"
        >
          <span className="material-symbols-outlined">skip_previous</span>
        </button>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="px-gutter-lg py-2 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg"
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          onClick={() => setTrackIdx((i) => (i + 1) % MUSIC_TRACKS.length)}
          aria-label="Next track"
          className="p-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container hover:opacity-85"
        >
          <span className="material-symbols-outlined">skip_next</span>
        </button>
      </div>
    </div>
  );
}
