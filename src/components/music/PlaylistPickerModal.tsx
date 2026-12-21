import React, { useEffect, useState } from 'react';
import type { JamendoTrackSnapshot } from '../../../shared/jamendo';
import type { MusicUserPlaylist } from '../../lib/backend';
import { Icon } from '../Icon';

interface PlaylistPickerModalProps {
  track: JamendoTrackSnapshot | null;
  playlists: MusicUserPlaylist[];
  /** Human-readable note about where playlists are stored. */
  storageNote: string;
  onClose: () => void;
  onAdd: (playlistId: string, track: JamendoTrackSnapshot) => Promise<boolean>;
  onCreateAndAdd: (name: string, track: JamendoTrackSnapshot) => Promise<boolean>;
}

export const PlaylistPickerModal: React.FC<PlaylistPickerModalProps> = ({
  track,
  playlists,
  storageNote,
  onClose,
  onAdd,
  onCreateAndAdd,
}) => {
  const [newName, setNewName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!track) return;
    setNewName('');
    setBusyId(null);
    setError(null);
  }, [track]);

  useEffect(() => {
    if (!track) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  if (!track) return null;

  const handleAdd = async (playlistId: string) => {
    setBusyId(playlistId);
    setError(null);
    try {
      const ok = await onAdd(playlistId, track);
      if (ok) onClose();
      else setError('Could not add the track. Check your connection and try again.');
    } catch {
      setError('Could not add the track. Check your connection and try again.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) {
      setError('Enter a name for the new playlist.');
      return;
    }
    setBusyId('new');
    setError(null);
    try {
      const ok = await onCreateAndAdd(name, track);
      if (ok) onClose();
      else setError('Could not create the playlist. Check your connection and try again.');
    } catch {
      setError('Could not create the playlist. Check your connection and try again.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Add ${track.title} to a playlist`}
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[80vh] overflow-y-auto rounded-2xl bg-dark-surface-container clay-panel p-gutter-md flex flex-col gap-gutter-sm">
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="min-w-0">
            <h2 className="font-headline text-headline-sm text-dark-on-surface">
              Add to playlist
            </h2>
            <p className="font-body text-body-sm text-dark-on-surface-variant truncate">
              {track.title} · {track.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist picker"
            className="w-8 h-8 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center shrink-0"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <p className="font-body text-body-sm text-dark-on-surface-variant">{storageNote}</p>

        {error && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-dark-error-container text-dark-on-error-container font-body text-body-sm"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="flex flex-col gap-1.5">
          <label
            htmlFor="playlist-picker-new-name"
            className="font-label text-label-sm text-dark-on-surface"
          >
            New personal playlist
          </label>
          <div className="flex items-center gap-gutter-xs">
            <input
              id="playlist-picker-new-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Late night coding"
              maxLength={80}
              className="flex-1 min-w-0 px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
            />
            <button
              type="submit"
              disabled={busyId !== null}
              className="px-gutter-md py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-60 shrink-0"
            >
              {busyId === 'new' ? 'Creating...' : 'Create & add'}
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Your playlists ({playlists.length})
          </span>
          {playlists.length === 0 ? (
            <p className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset font-body text-body-sm text-dark-on-surface-variant text-center">
              You have no personal playlists yet. Create one above.
            </p>
          ) : (
            <ul className="flex flex-col gap-1 max-h-56 overflow-y-auto pr-1">
              {playlists.map((playlist) => {
                const alreadyIn = playlist.tracks.some((row) => row.id === track.id);
                return (
                  <li key={playlist.id}>
                    <button
                      type="button"
                      disabled={busyId !== null || alreadyIn}
                      onClick={() => void handleAdd(playlist.id)}
                      className="w-full p-2.5 rounded-xl bg-dark-surface-container-lowest clay-inset flex items-center justify-between gap-gutter-sm text-left hover:bg-dark-surface-container-high/60 transition-colors disabled:opacity-70 disabled:cursor-default"
                    >
                      <span className="flex flex-col min-w-0">
                        <span className="font-title text-title-sm text-dark-on-surface truncate">
                          {playlist.name}
                        </span>
                        <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                          {playlist.tracks.length} track{playlist.tracks.length === 1 ? '' : 's'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-label text-label-sm text-dark-secondary shrink-0">
                        <Icon
                          name={alreadyIn ? 'check' : busyId === playlist.id ? 'hourglass_top' : 'add'}
                          size={15}
                        />
                        {alreadyIn ? 'Added' : busyId === playlist.id ? 'Adding...' : 'Add'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
