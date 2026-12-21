import React from 'react';
import type { JamendoTrack, JamendoTrackSnapshot } from '../../../shared/jamendo';
import { jamendoLibraryTrackId, jamendoNumericTrackId } from '../../../shared/jamendo';
import { formatTrackDuration } from '../../utils/musicLogic';
import type { MusicVibe } from '../../types';
import { Icon } from '../Icon';
import { SafeImage } from '../SafeImage';

/**
 * UI-neutral track shape shared by Jamendo API results (`JamendoTrack`) and
 * saved liked/playlist snapshots (`JamendoTrackSnapshot`). Every field is
 * either returned by Jamendo or copied from a Jamendo snapshot — nothing is
 * invented client-side.
 */
export interface DisplayMusicTrack {
  id: string;
  /** Numeric Jamendo id when this is a Jamendo record. */
  jamendoId: string | null;
  title: string;
  artist: string;
  artistId: string | null;
  album: string | null;
  albumId: string | null;
  coverImage: string | null;
  durationSec: number;
  vibe: MusicVibe;
  streamUrl: string | null;
  /** False only when Jamendo explicitly returned no licensed stream URL. */
  streamAllowed: boolean;
  nonCommercial: boolean;
  licenseCcurl: string | null;
}

export function displayFromJamendo(track: JamendoTrack): DisplayMusicTrack {
  return {
    id: jamendoLibraryTrackId(track),
    jamendoId: track.id,
    title: track.title,
    artist: track.artist,
    artistId: track.artistId,
    album: track.album,
    albumId: track.albumId,
    coverImage: track.coverImage,
    durationSec: track.durationSec,
    vibe: track.vibe,
    streamUrl: track.streamAllowed ? track.streamUrl : null,
    streamAllowed: track.streamAllowed && Boolean(track.streamUrl),
    nonCommercial: track.nonCommercial,
    licenseCcurl: track.licenseCcurl,
  };
}

export function displayFromSnapshot(snapshot: JamendoTrackSnapshot): DisplayMusicTrack {
  const jamendoId = snapshot.id.startsWith('jamendo-')
    ? jamendoNumericTrackId(snapshot.id)
    : null;
  return {
    id: snapshot.id,
    jamendoId,
    title: snapshot.title,
    artist: snapshot.artist,
    artistId: snapshot.artistId,
    album: snapshot.album,
    albumId: snapshot.albumId,
    coverImage: snapshot.coverImage,
    durationSec: snapshot.durationSec,
    vibe: snapshot.vibe,
    streamUrl: snapshot.streamUrl,
    // Saved snapshots are always actionable: Jamendo ones can refresh their
    // stream URL from the API, built-in ones play through the synth engine.
    streamAllowed: true,
    nonCommercial: snapshot.nonCommercial,
    licenseCcurl: snapshot.licenseCcurl,
  };
}

export function snapshotFromDisplay(track: DisplayMusicTrack): JamendoTrackSnapshot {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    artistId: track.artistId,
    album: track.album,
    albumId: track.albumId,
    coverImage: track.coverImage,
    durationSec: track.durationSec,
    vibe: track.vibe,
    streamUrl: track.streamUrl,
    nonCommercial: track.nonCommercial,
    licenseCcurl: track.licenseCcurl,
  };
}

export function isDisplayTrackPlayable(track: DisplayMusicTrack): boolean {
  return track.streamAllowed;
}

interface DiscoveryTrackListProps {
  tracks: DisplayMusicTrack[];
  activeTrackId?: string;
  isPlaying?: boolean;
  isLiked: (trackId: string) => boolean;
  onPlay: (track: DisplayMusicTrack) => void;
  onPlayNext?: (track: DisplayMusicTrack) => void;
  onToggleLike: (track: DisplayMusicTrack) => void;
  onAddToPlaylist?: (track: DisplayMusicTrack) => void;
  onRemove?: (track: DisplayMusicTrack) => void;
  onOpenArtist?: (artistId: string) => void;
  onOpenAlbum?: (albumId: string) => void;
  emptyText?: string;
}

export const DiscoveryTrackList: React.FC<DiscoveryTrackListProps> = ({
  tracks,
  activeTrackId,
  isPlaying = false,
  isLiked,
  onPlay,
  onPlayNext,
  onToggleLike,
  onAddToPlaylist,
  onRemove,
  onOpenArtist,
  onOpenAlbum,
  emptyText = 'No tracks to show.',
}) => {
  if (tracks.length === 0) {
    return (
      <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center flex flex-col items-center gap-gutter-xs">
        <Icon name="music_off" size={20} className="text-dark-secondary" />
        <p className="font-body text-body-sm text-dark-on-surface-variant">{emptyText}</p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-gutter-xs">
      {tracks.map((track) => {
        const playable = isDisplayTrackPlayable(track);
        const liked = isLiked(track.id);
        const isCurrent = activeTrackId === track.id;
        return (
          <li
            key={track.id}
            className={`p-2.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm ${
              isCurrent ? 'ring-2 ring-dark-primary/70' : ''
            }`}
          >
            <div className="flex items-center gap-gutter-sm min-w-0 flex-1">
              <SafeImage
                src={track.coverImage ?? ''}
                alt={`${track.title} cover`}
                fallbackIcon="music_note"
                className="w-10 h-10 rounded-lg object-cover shrink-0"
              />
              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center gap-gutter-xs min-w-0">
                  <h4 className="font-title text-title-sm text-dark-on-surface truncate">
                    {track.title}
                  </h4>
                  {track.nonCommercial && (
                    <span
                      title="Creative Commons Non-Commercial licence"
                      className="px-1.5 py-0.5 rounded-md bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm shrink-0"
                    >
                      NC
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 min-w-0 font-body text-body-sm text-dark-on-surface-variant">
                  {track.artistId && onOpenArtist ? (
                    <button
                      type="button"
                      onClick={() => onOpenArtist(track.artistId!)}
                      className="truncate hover:text-dark-secondary hover:underline"
                    >
                      {track.artist}
                    </button>
                  ) : (
                    <span className="truncate">{track.artist}</span>
                  )}
                  <span aria-hidden="true">·</span>
                  {track.albumId && onOpenAlbum ? (
                    <button
                      type="button"
                      onClick={() => onOpenAlbum(track.albumId!)}
                      className="truncate hover:text-dark-secondary hover:underline"
                    >
                      {track.album ?? 'Single'}
                    </button>
                  ) : (
                    <span className="truncate">{track.album ?? 'Single'}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-gutter-xs shrink-0">
              <span className="hidden md:inline font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                {formatTrackDuration(track.durationSec)}
              </span>
              {onToggleLike && (
                <button
                  type="button"
                  onClick={() => onToggleLike(track)}
                  aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                  title={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                    liked
                      ? 'bg-dark-primary-container/25 text-dark-primary'
                      : 'bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-primary'
                  }`}
                >
                  <Icon name="favorite" size={15} filled={liked} />
                </button>
              )}
              {onAddToPlaylist && (
                <button
                  type="button"
                  onClick={() => onAddToPlaylist(track)}
                  aria-label={`Add ${track.title} to a playlist`}
                  title="Add to playlist"
                  className="w-7 h-7 rounded-lg flex items-center justify-center bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-secondary transition-colors"
                >
                  <Icon name="playlist_add" size={15} />
                </button>
              )}
              {onPlayNext && (
                <button
                  type="button"
                  disabled={!playable}
                  onClick={() => onPlayNext(track)}
                  aria-label={`Play ${track.title} next`}
                  title={playable ? 'Play next' : 'Jamendo did not return a licensed stream URL'}
                  className="w-7 h-7 rounded-lg flex items-center justify-center bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-secondary transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Icon name="playlist_play" size={15} />
                </button>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(track)}
                  aria-label={`Remove ${track.title} from playlist`}
                  title="Remove from playlist"
                  className="w-7 h-7 rounded-lg flex items-center justify-center bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-error transition-colors"
                >
                  <Icon name="close" size={15} />
                </button>
              )}
              <button
                type="button"
                disabled={!playable}
                onClick={() => onPlay(track)}
                aria-label={playable ? `Play ${track.title}` : `${track.title} is not streamable`}
                title={playable ? 'Play' : 'Jamendo did not return a licensed stream URL'}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                  isCurrent
                    ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                    : playable
                    ? 'bg-dark-surface-container-high clay-pill text-dark-secondary hover:bg-dark-primary-container hover:text-dark-on-primary-container'
                    : 'bg-dark-surface-container-high clay-pill text-dark-on-surface-variant opacity-50 cursor-not-allowed'
                }`}
              >
                <Icon
                  name={isCurrent && isPlaying ? 'pause' : 'play_arrow'}
                  size={18}
                  filled
                />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
};
