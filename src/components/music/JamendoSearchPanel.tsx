import React, { useState } from 'react';
import {
  jamendoLibraryTrackId,
  type JamendoAlbum,
  type JamendoArtist,
  type JamendoTrack,
} from '../../../shared/jamendo';
import {
  JamendoApiError,
  jamendoApi,
  jamendoApiConfigured,
  type JamendoSearchType,
} from '../../api/jamendo';
import { formatTrackDuration } from '../../utils/musicLogic';
import type { MusicTrackAddPayload } from '../../types';
import { Icon } from '../Icon';
import { SafeImage } from '../SafeImage';

interface JamendoSearchPanelProps {
  onAddTrack: (payload: MusicTrackAddPayload) => void;
  /** Liked-songs state / actions (optional so the panel can be used standalone). */
  isTrackLiked?: (snapshotId: string) => boolean;
  onToggleLike?: (track: JamendoTrack) => void;
  onAddToPlaylist?: (track: JamendoTrack) => void;
  /** Navigate to dedicated artist / album pages instead of the inline view. */
  onOpenArtist?: (artist: JamendoArtist) => void;
  onOpenAlbum?: (album: JamendoAlbum) => void;
}

interface CollectionView {
  title: string;
  subtitle: string;
  image: string | null;
  tracks: JamendoTrack[];
}

const SEARCH_TYPES: { id: JamendoSearchType; label: string; icon: string }[] = [
  { id: 'tracks', label: 'Tracks', icon: 'music_note' },
  { id: 'artists', label: 'Artists', icon: 'person' },
  { id: 'albums', label: 'Albums', icon: 'album' },
];

const PAGE_SIZE = 24;

function toAddPayload(track: JamendoTrack): MusicTrackAddPayload {
  return {
    id: jamendoLibraryTrackId(track),
    title: track.title,
    artist: track.artist,
    album: track.album ?? undefined,
    vibe: track.vibe,
    coverImage: track.coverImage ?? undefined,
    audioUrl: track.streamUrl ?? undefined,
    durationSec: track.durationSec,
    source: 'jamendo',
    nonCommercial: track.nonCommercial,
    artistId: track.artistId,
    albumId: track.albumId,
    licenseCcurl: track.licenseCcurl,
  };
}

const JamendoTrackRow: React.FC<{
  track: JamendoTrack;
  onAdd: (track: JamendoTrack) => void;
  liked?: boolean;
  onToggleLike?: (track: JamendoTrack) => void;
  onAddToPlaylist?: (track: JamendoTrack) => void;
}> = ({ track, onAdd, liked = false, onToggleLike, onAddToPlaylist }) => {
  const playable = track.streamAllowed && Boolean(track.streamUrl);
  return (
    <article className="p-2.5 rounded-xl bg-dark-surface-container clay-card flex items-center justify-between gap-gutter-sm">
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
          <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
            {track.artist}
            {track.album ? ` · ${track.album}` : ' · Single'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-gutter-xs shrink-0">
        <span className="hidden sm:inline font-mono text-mono-sm text-dark-on-surface-variant tabular-nums mr-1">
          {playable ? formatTrackDuration(track.durationSec) : 'No stream'}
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
            <Icon name="favorite" size={14} filled={liked} />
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
            <Icon name="playlist_add" size={14} />
          </button>
        )}
        {track.shareUrl && (
          <a
            href={track.shareUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${track.title} on Jamendo`}
            className="w-7 h-7 rounded-lg flex items-center justify-center bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-secondary transition-colors"
          >
            <Icon name="open_in_new" size={14} />
          </a>
        )}
        <button
          type="button"
          disabled={!playable}
          onClick={() => onAdd(track)}
          aria-label={playable ? `Add and play ${track.title}` : `${track.title} is not streamable`}
          title={playable ? 'Add to library and play' : 'Jamendo did not return a licensed stream URL'}
          className={`inline-flex items-center gap-1 px-gutter-sm h-8 rounded-lg font-label text-label-sm transition-colors ${
            playable
              ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary hover:opacity-95'
              : 'bg-dark-surface-container-lowest clay-inset text-dark-on-surface-variant opacity-60 cursor-not-allowed'
          }`}
        >
          <Icon name="playlist_add" size={15} />
          <span className="hidden sm:inline">{playable ? 'Add & Play' : 'Unavailable'}</span>
        </button>
      </div>
    </article>
  );
};

export const JamendoSearchPanel: React.FC<JamendoSearchPanelProps> = ({
  onAddTrack,
  isTrackLiked,
  onToggleLike,
  onAddToPlaylist,
  onOpenArtist,
  onOpenAlbum,
}) => {
  const [query, setQuery] = useState('');
  const [searchType, setSearchType] = useState<JamendoSearchType>('tracks');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [collectionLoading, setCollectionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [tracks, setTracks] = useState<JamendoTrack[]>([]);
  const [artists, setArtists] = useState<JamendoArtist[]>([]);
  const [albums, setAlbums] = useState<JamendoAlbum[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [collection, setCollection] = useState<CollectionView | null>(null);

  const describeError = (err: unknown) =>
    err instanceof JamendoApiError
      ? err.message
      : 'Could not reach Jamendo right now. Please try again.';

  const resetResults = () => {
    setTracks([]);
    setArtists([]);
    setAlbums([]);
    setHasMore(false);
    setCollection(null);
    setError(null);
    setHasSearched(false);
  };

  const runSearch = async (offset: number) => {
    if (offset === 0) {
      setLoading(true);
      setError(null);
      setCollection(null);
    } else {
      setLoadingMore(true);
    }
    try {
      const res = await jamendoApi.search({
        q: query.trim(),
        type: searchType,
        limit: PAGE_SIZE,
        offset,
      });
      setTracks((prev) => (offset === 0 ? res.tracks : [...prev, ...res.tracks]));
      setArtists(res.artists);
      setAlbums(res.albums);
      setHasMore(res.hasMore);
      setHasSearched(true);
    } catch (err) {
      setError(describeError(err));
      if (offset === 0) {
        setTracks([]);
        setArtists([]);
        setAlbums([]);
        setHasMore(false);
      }
      setHasSearched(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(0);
  };

  const handleTypeChange = (next: JamendoSearchType) => {
    if (next === searchType) return;
    setSearchType(next);
    resetResults();
  };

  const openArtist = async (artist: JamendoArtist) => {
    if (onOpenArtist) {
      onOpenArtist(artist);
      return;
    }
    setCollectionLoading(true);
    setError(null);
    try {
      const res = await jamendoApi.artist(artist.id);
      setCollection({
        title: res.artist.name,
        subtitle: 'Artist',
        image: res.artist.image,
        tracks: res.tracks,
      });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setCollectionLoading(false);
    }
  };

  const openAlbum = async (album: JamendoAlbum) => {
    if (onOpenAlbum) {
      onOpenAlbum(album);
      return;
    }
    setCollectionLoading(true);
    setError(null);
    try {
      const res = await jamendoApi.album(album.id);
      setCollection({
        title: res.album.name,
        subtitle: res.album.artist ? `Album · ${res.album.artist}` : 'Album',
        image: res.album.image,
        tracks: res.tracks,
      });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setCollectionLoading(false);
    }
  };

  const handleAdd = (track: JamendoTrack) => {
    if (!track.streamAllowed || !track.streamUrl) return;
    onAddTrack(toAddPayload(track));
  };

  if (!jamendoApiConfigured) {
    return (
      <div className="rounded-xl bg-dark-surface-container clay-card p-3.5 flex items-start gap-gutter-sm border border-dark-outline-variant/40">
        <Icon name="info" size={18} className="text-dark-secondary mt-0.5 shrink-0" />
        <div className="flex flex-col gap-1">
          <p className="font-title text-title-sm text-dark-on-surface">
            Jamendo discovery is not configured
          </p>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            Set <span className="font-mono text-mono-sm">VITE_SUPABASE_URL</span> and{' '}
            <span className="font-mono text-mono-sm">VITE_SUPABASE_PUBLISHABLE_KEY</span> and add{' '}
            <span className="font-mono text-mono-sm">JAMENDO_CLIENT_ID</span> as a Supabase
            Edge Function secret to enable song search.
          </p>
        </div>
      </div>
    );
  }

  const hasResults =
    tracks.length > 0 || artists.length > 0 || albums.length > 0 || Boolean(collection);

  return (
    <section
      aria-label="Jamendo music discovery"
      className="rounded-xl bg-dark-surface-container clay-card p-3.5 flex flex-col gap-gutter-sm border border-dark-outline-variant/40"
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
        <div className="flex items-center gap-gutter-xs">
          <Icon name="library_music" size={16} className="text-dark-secondary" />
          <h2 className="font-title text-title-md text-dark-on-surface">Jamendo Discovery</h2>
          <span className="px-1.5 py-0.5 rounded-md bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm">
            Creative Commons
          </span>
        </div>
        <span className="font-body text-body-sm text-dark-on-surface-variant">
          Search licensed tracks and add them to the lounge
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col md:flex-row gap-gutter-sm">
        <div className="flex items-center gap-gutter-xs">
          {SEARCH_TYPES.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={searchType === option.id}
              onClick={() => handleTypeChange(option.id)}
              className={`inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-full font-label text-label-sm transition-colors ${
                searchType === option.id
                  ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
                  : 'bg-dark-surface-container-lowest clay-inset text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              <Icon name={option.icon} size={13} />
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex-1 flex items-center gap-gutter-xs">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              searchType === 'tracks'
                ? 'Search Jamendo tracks, artists, albums or tags...'
                : searchType === 'artists'
                ? 'Search Jamendo artists...'
                : 'Search Jamendo albums...'
            }
            aria-label="Jamendo search query"
            className="flex-1 w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1 px-gutter-md py-2 rounded-xl bg-dark-secondary-container text-dark-on-secondary-container clay-pill hover:opacity-90 disabled:opacity-60 font-label text-label-md shrink-0"
          >
            <Icon name="search" size={16} />
            <span>{loading ? 'Searching...' : 'Search'}</span>
          </button>
        </div>
      </form>

      {loading && (
        <div className="flex items-center gap-gutter-sm p-3 rounded-xl bg-dark-surface-container-lowest clay-inset text-dark-on-surface-variant">
          <Icon name="graphic_eq" size={16} className="text-dark-secondary animate-pulse" />
          <span className="font-body text-body-sm">Searching Jamendo...</span>
        </div>
      )}

      {error && !loading && (
        <div
          role="alert"
          className="flex items-start gap-gutter-sm p-3 rounded-xl bg-dark-error-container text-dark-on-error-container"
        >
          <Icon name="error_outline" size={18} className="mt-0.5 shrink-0" />
          <div className="flex flex-col gap-1 min-w-0">
            <p className="font-body text-body-sm">{error}</p>
            <button
              type="button"
              onClick={() => void runSearch(0)}
              className="self-start font-label text-label-sm underline hover:no-underline"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {collectionLoading && !loading && (
        <div className="flex items-center gap-gutter-sm p-3 rounded-xl bg-dark-surface-container-lowest clay-inset text-dark-on-surface-variant">
          <Icon name="graphic_eq" size={16} className="text-dark-secondary animate-pulse" />
          <span className="font-body text-body-sm">Loading tracks...</span>
        </div>
      )}

      {!loading && hasSearched && !error && !collection && !hasResults && (
        <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center flex flex-col items-center gap-gutter-xs">
          <Icon name="music_off" size={22} className="text-dark-secondary" />
          <p className="font-title text-title-sm text-dark-on-surface">No Jamendo results</p>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            Try a different search term or switch between tracks, artists and albums.
          </p>
        </div>
      )}

      {collection && !collectionLoading && (
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <SafeImage
                src={collection.image ?? ''}
                alt={collection.title}
                fallbackIcon="album"
                className="w-10 h-10 rounded-lg object-cover shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <h3 className="font-title text-title-sm text-dark-on-surface truncate">
                  {collection.title}
                </h3>
                <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                  {collection.subtitle} · {collection.tracks.length} tracks
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCollection(null)}
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm shrink-0"
            >
              <Icon name="arrow_back" size={14} />
              Back to results
            </button>
          </div>

          <div className="flex flex-col gap-gutter-xs max-h-80 overflow-y-auto pr-1">
            {collection.tracks.length === 0 ? (
              <div className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset text-center">
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  Jamendo returned no tracks for this release.
                </p>
              </div>
            ) : (
              collection.tracks.map((track) => (
                <JamendoTrackRow
                  key={track.id}
                  track={track}
                  onAdd={handleAdd}
                  liked={Boolean(isTrackLiked?.(jamendoLibraryTrackId(track)))}
                  onToggleLike={onToggleLike}
                  onAddToPlaylist={onAddToPlaylist}
                />
              ))
            )}
          </div>
        </div>
      )}

      {!collection && tracks.length > 0 && !loading && (
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex flex-col gap-gutter-xs max-h-80 overflow-y-auto pr-1">
            {tracks.map((track) => (
              <JamendoTrackRow
                key={track.id}
                track={track}
                onAdd={handleAdd}
                liked={Boolean(isTrackLiked?.(jamendoLibraryTrackId(track)))}
                onToggleLike={onToggleLike}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
          {hasMore && searchType === 'tracks' && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void runSearch(tracks.length)}
              className="self-center px-gutter-md py-1.5 rounded-full bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest disabled:opacity-60 font-label text-label-sm"
            >
              {loadingMore ? 'Loading more...' : 'Load more tracks'}
            </button>
          )}
        </div>
      )}

      {!collection && artists.length > 0 && !loading && (
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Artists
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs max-h-80 overflow-y-auto pr-1">
            {artists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => void openArtist(artist)}
                className="p-2.5 rounded-xl bg-dark-surface-container-lowest clay-inset flex items-center gap-gutter-sm text-left hover:bg-dark-surface-container-high/60 transition-colors"
              >
                <SafeImage
                  src={artist.image ?? ''}
                  alt={artist.name}
                  fallbackIcon="person"
                  className="w-10 h-10 rounded-full object-cover shrink-0"
                />
                <span className="flex flex-col min-w-0">
                  <span className="font-title text-title-sm text-dark-on-surface truncate">
                    {artist.name}
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                    View tracks
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!collection && albums.length > 0 && !loading && (
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Albums
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs max-h-80 overflow-y-auto pr-1">
            {albums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => void openAlbum(album)}
                className="p-2.5 rounded-xl bg-dark-surface-container-lowest clay-inset flex items-center gap-gutter-sm text-left hover:bg-dark-surface-container-high/60 transition-colors"
              >
                <SafeImage
                  src={album.image ?? ''}
                  alt={album.name}
                  fallbackIcon="album"
                  className="w-10 h-10 rounded-lg object-cover shrink-0"
                />
                <span className="flex flex-col min-w-0">
                  <span className="font-title text-title-sm text-dark-on-surface truncate">
                    {album.name}
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                    {album.artist ?? 'Various artists'}
                    {album.releasedate ? ` · ${album.releasedate.slice(0, 4)}` : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
