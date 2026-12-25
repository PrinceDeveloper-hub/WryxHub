import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JamendoTrackSnapshot } from '../../shared/jamendo';
import {
  JamendoApiError,
  jamendoApi,
  jamendoApiConfigured,
  type JamendoAlbumResponse,
  type JamendoArtistResponse,
  type JamendoDiscoverResponse,
  type JamendoSearchResponse,
} from '../api/jamendo';
import {
  DiscoveryTrackList,
  displayFromJamendo,
  displayFromSnapshot,
  snapshotFromDisplay,
  type DisplayMusicTrack,
} from '../components/music/DiscoveryTrackList';
import { Icon } from '../components/Icon';
import { MotionMain } from '../components/MotionShell';
import { SafeImage } from '../components/SafeImage';
import { TopHeader } from '../components/TopHeader';
import type { MusicLikedTrack, MusicUserPlaylist } from '../lib/backend';
import type { UserSettings, WorkspaceScreen } from '../types';
import { formatTrackDuration } from '../utils/musicLogic';

export type MusicDiscoveryMode = 'discover' | 'artist' | 'album' | 'library';

interface MusicDiscoveryViewProps {
  mode: MusicDiscoveryMode;
  artistId?: string;
  albumId?: string;
  likedTracks: MusicLikedTrack[];
  playlists: MusicUserPlaylist[];
  /** True when likes/playlists live in Convex (false = local fallback). */
  libraryBackedByConvex: boolean;
  activeTrackId?: string;
  isPlaying: boolean;
  userSettings: UserSettings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onOpenDiscover: () => void;
  onOpenLibrary: () => void;
  onOpenArtist: (artistId: string) => void;
  onOpenAlbum: (albumId: string) => void;
  onPlayTrack: (track: DisplayMusicTrack) => void;
  onPlayNext: (track: DisplayMusicTrack) => void;
  onToggleLike: (track: DisplayMusicTrack) => void;
  onAddToPlaylist: (snapshot: JamendoTrackSnapshot) => void;
  onCreatePlaylist: (name: string, description?: string) => Promise<boolean>;
  onUpdatePlaylist: (
    playlistId: string,
    patch: { name?: string; description?: string }
  ) => Promise<boolean>;
  onDeletePlaylist: (playlistId: string) => Promise<boolean>;
  onRemoveFromPlaylist: (playlistId: string, trackId: string) => Promise<boolean>;
}

function describeError(err: unknown): string {
  if (err instanceof JamendoApiError) return err.message;
  return 'Could not reach the music API right now. Please try again.';
}

/**
 * Runtime-normalize a discovery response before storing it. The server shape
 * is typed as required, but the deployed Jamendo Edge Function can return a
 * partial/legacy payload (e.g. an older build or a cached row written before
 * `curatedPlaylists` existed). Rendering such a feed crashes on
 * `feed.curatedPlaylists.map`, so every array field is coerced to an array
 * here — one guard instead of null checks scattered across the renderer.
 */
function normalizeDiscover(raw: JamendoDiscoverResponse): JamendoDiscoverResponse {
  const asArray = (value: unknown): unknown => (Array.isArray(value) ? value : []);
  return {
    ...raw,
    curatedPlaylists: asArray(raw.curatedPlaylists) as JamendoDiscoverResponse['curatedPlaylists'],
    popularTracks: asArray(raw.popularTracks) as JamendoDiscoverResponse['popularTracks'],
    newReleases: asArray(raw.newReleases) as JamendoDiscoverResponse['newReleases'],
    artists: asArray(raw.artists) as JamendoDiscoverResponse['artists'],
    albums: asArray(raw.albums) as JamendoDiscoverResponse['albums'],
  };
}

function normalizeSearch(raw: JamendoSearchResponse): JamendoSearchResponse {
  const asArray = (value: unknown): unknown => (Array.isArray(value) ? value : []);
  return {
    ...raw,
    tracks: asArray(raw.tracks) as JamendoSearchResponse['tracks'],
    artists: asArray(raw.artists) as JamendoSearchResponse['artists'],
    albums: asArray(raw.albums) as JamendoSearchResponse['albums'],
  };
}

function normalizeArtist(raw: JamendoArtistResponse): JamendoArtistResponse {
  return {
    ...raw,
    tracks: Array.isArray(raw.tracks) ? raw.tracks : [],
  };
}

function normalizeAlbum(raw: JamendoAlbumResponse): JamendoAlbumResponse {
  return {
    ...raw,
    tracks: Array.isArray(raw.tracks) ? raw.tracks : [],
  };
}

function relativeUpdated(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60_000) return 'just now';
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.round(mins / 60)}h ago`;
}

function formatReleaseDate(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

function sumDuration(tracks: { durationSec: number }[]): string {
  return formatTrackDuration(tracks.reduce((sum, track) => sum + (track.durationSec || 0), 0));
}

const JamendoConfigNotice: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="rounded-xl bg-dark-surface-container clay-card p-3.5 flex items-start gap-gutter-sm border border-dark-outline-variant/40">
    <Icon name="info" size={18} className="text-dark-secondary mt-0.5 shrink-0" />
    <div className="flex flex-col gap-1">
      <p className="font-title text-title-sm text-dark-on-surface">
        Jamendo discovery is not configured
      </p>
      <p className="font-body text-body-sm text-dark-on-surface-variant">
        Set <span className="font-mono text-mono-sm">VITE_SUPABASE_URL</span> and{' '}
        <span className="font-mono text-mono-sm">VITE_SUPABASE_PUBLISHABLE_KEY</span> and add{' '}
        <span className="font-mono text-mono-sm">JAMENDO_CLIENT_ID</span> as a Supabase Edge Function
        secret to enable automatic discovery. Your own liked songs and playlists still work.
      </p>
      {!compact && (
        <p className="font-body text-body-sm text-dark-on-surface-variant">
          No Jamendo records are shown or fabricated while the integration is unconfigured.
        </p>
      )}
    </div>
  </div>
);

const SectionTitle: React.FC<{
  icon: string;
  title: string;
  subtitle?: string;
  badge?: string;
}> = ({ icon, title, subtitle, badge }) => (
  <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
    <div className="flex items-center gap-gutter-xs min-w-0">
      <Icon name={icon} size={17} className="text-dark-secondary shrink-0" />
      <h2 className="font-headline text-headline-sm text-dark-on-surface">{title}</h2>
      {badge && (
        <span className="px-1.5 py-0.5 rounded-md bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm shrink-0">
          {badge}
        </span>
      )}
    </div>
    {subtitle && (
      <span className="font-body text-body-sm text-dark-on-surface-variant">{subtitle}</span>
    )}
  </div>
);

export const MusicDiscoveryView: React.FC<MusicDiscoveryViewProps> = ({
  mode,
  artistId,
  albumId,
  likedTracks,
  playlists,
  libraryBackedByConvex,
  activeTrackId,
  isPlaying,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onStartMeeting,
  onNavigate,
  onOpenDiscover,
  onOpenLibrary,
  onOpenArtist,
  onOpenAlbum,
  onPlayTrack,
  onPlayNext,
  onToggleLike,
  onAddToPlaylist,
  onCreatePlaylist,
  onUpdatePlaylist,
  onDeletePlaylist,
  onRemoveFromPlaylist,
}) => {
  /* ------------------------------------------------------------ discovery */
  const [feed, setFeed] = useState<JamendoDiscoverResponse | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const feedRequestRef = useRef(0);

  const loadFeed = useCallback(async (force: boolean) => {
    if (!jamendoApiConfigured) return;
    const reqId = ++feedRequestRef.current;
    if (force) setRefreshing(true);
    else setFeedLoading(true);
    setFeedError(null);
    try {
      const data = await jamendoApi.discover({ refresh: force });
      if (reqId !== feedRequestRef.current) return;
      setFeed(normalizeDiscover(data));
    } catch (err) {
      if (reqId !== feedRequestRef.current) return;
      setFeedError(describeError(err));
    } finally {
      if (reqId === feedRequestRef.current) {
        setFeedLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (mode !== 'discover' || !jamendoApiConfigured) return;
    void loadFeed(false);
    // Re-check every 5 min; the server refreshes its cached feed every 10 min.
    const timer = window.setInterval(() => {
      void loadFeed(false);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [mode, loadFeed]);

  const [expandedCuratedId, setExpandedCuratedId] = useState<string | null>(null);

  /* -------------------------------------------------------------- search */
  const [searchResults, setSearchResults] = useState<JamendoSearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'discover' || !jamendoApiConfigured) {
      setSearchResults(null);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      setSearchError(null);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      jamendoApi
        .search({ q, type: 'all', limit: 12 })
        .then((res) => {
          if (cancelled) return;
          setSearchResults(normalizeSearch(res));
          setSearchError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setSearchError(describeError(err));
          setSearchResults(null);
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, searchQuery]);

  /* --------------------------------------------------------- artist page */
  const [artistData, setArtistData] = useState<JamendoArtistResponse | null>(null);
  const [artistLoading, setArtistLoading] = useState(false);
  const [artistError, setArtistError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'artist' || !jamendoApiConfigured || !artistId) return;
    let cancelled = false;
    setArtistData(null);
    setArtistLoading(true);
    setArtistError(null);
    jamendoApi
      .artist(artistId)
      .then((res) => {
        if (res && !cancelled) setArtistData(normalizeArtist(res));
      })
      .catch((err) => {
        if (!cancelled) setArtistError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setArtistLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, artistId]);

  /* ---------------------------------------------------------- album page */
  const [albumData, setAlbumData] = useState<JamendoAlbumResponse | null>(null);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumError, setAlbumError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'album' || !jamendoApiConfigured || !albumId) return;
    let cancelled = false;
    setAlbumData(null);
    setAlbumLoading(true);
    setAlbumError(null);
    jamendoApi
      .album(albumId)
      .then((res) => {
        if (res && !cancelled) setAlbumData(normalizeAlbum(res));
      })
      .catch((err) => {
        if (!cancelled) setAlbumError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setAlbumLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, albumId]);

  /* -------------------------------------------------------------- library */
  const [libraryTab, setLibraryTab] = useState<'liked' | 'playlists'>('liked');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'library') return;
    setLibraryTab(searchQuery.trim().length > 0 ? 'liked' : 'liked');
  }, [mode, searchQuery]);

  const likedIdSet = useMemo(
    () => new Set((likedTracks ?? []).map((track) => track.id)),
    [likedTracks]
  );
  const isLiked = useCallback((id: string) => likedIdSet.has(id), [likedIdSet]);

  const likedDisplayTracks = useMemo(
    () => (likedTracks ?? []).map((track) => displayFromSnapshot(track)),
    [likedTracks]
  );

  const selectedPlaylist = useMemo(
    () => playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId]
  );

  const handleAddDisplayToPlaylist = (track: DisplayMusicTrack) => {
    onAddToPlaylist(snapshotFromDisplay(track));
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPlaylistName.trim();
    if (!name || creatingPlaylist) return;
    setCreatingPlaylist(true);
    const ok = await onCreatePlaylist(name, newPlaylistDesc.trim() || undefined);
    setCreatingPlaylist(false);
    if (ok) {
      setNewPlaylistName('');
      setNewPlaylistDesc('');
    }
  };

  const startEditing = (playlist: MusicUserPlaylist) => {
    setEditingId(playlist.id);
    setEditName(playlist.name);
    setEditDesc(playlist.description ?? '');
    setConfirmDeleteId(null);
  };

  const saveEdit = async (e: React.FormEvent, playlistId: string) => {
    e.preventDefault();
    const name = editName.trim();
    if (!name) return;
    const ok = await onUpdatePlaylist(playlistId, {
      name,
      description: editDesc.trim(),
    });
    if (ok) setEditingId(null);
  };

  const confirmDelete = async (playlistId: string) => {
    setDeletingId(playlistId);
    const ok = await onDeletePlaylist(playlistId);
    setDeletingId(null);
    if (ok) {
      setConfirmDeleteId(null);
      if (selectedPlaylistId === playlistId) setSelectedPlaylistId(null);
    }
  };

  const navButtonClass = (active: boolean) =>
    `inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-full font-label text-label-sm transition-colors ${
      active
        ? 'bg-dark-primary-container text-dark-on-primary-container clay-btn-primary'
        : 'bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface'
    }`;

  const libraryStorageNote = libraryBackedByConvex
    ? 'Liked songs and personal playlists are saved to your WryxHub account in the Convex database.'
    : 'Local mode: liked songs and personal playlists are kept in this browser until a Convex backend is connected.';

  const renderDiscover = () => {
    if (!jamendoApiConfigured) {
      return <JamendoConfigNotice />;
    }

    const searching = searchQuery.trim().length >= 2;

    return (
      <div className="flex flex-col gap-gutter-md">
        {searching && (
          <section className="rounded-xl bg-dark-surface-container clay-card p-3.5 flex flex-col gap-gutter-sm border border-dark-secondary/30">
            <SectionTitle
              icon="search"
              title={`Search results for "${searchQuery.trim()}"`}
              subtitle="Jamendo catalogue"
            />
            {searchLoading && (
              <div className="flex items-center gap-gutter-sm p-3 rounded-xl bg-dark-surface-container-lowest clay-inset text-dark-on-surface-variant">
                <Icon name="graphic_eq" size={16} className="text-dark-secondary animate-pulse" />
                <span className="font-body text-body-sm">Searching Jamendo...</span>
              </div>
            )}
            {searchError && !searchLoading && (
              <div
                role="alert"
                className="flex items-start gap-gutter-sm p-3 rounded-xl bg-dark-error-container text-dark-on-error-container"
              >
                <Icon name="error_outline" size={18} className="mt-0.5 shrink-0" />
                <p className="font-body text-body-sm">{searchError}</p>
              </div>
            )}
            {searchResults && !searchLoading && !searchError && (
              <div className="flex flex-col gap-gutter-sm">
                {searchResults.tracks.length > 0 && (
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Tracks ({searchResults.tracks.length}
                      {searchResults.hasMore ? '+' : ''})
                    </span>
                    <DiscoveryTrackList
                      tracks={searchResults.tracks.map(displayFromJamendo)}
                      activeTrackId={activeTrackId}
                      isPlaying={isPlaying}
                      isLiked={isLiked}
                      onPlay={onPlayTrack}
                      onPlayNext={onPlayNext}
                      onToggleLike={onToggleLike}
                      onAddToPlaylist={handleAddDisplayToPlaylist}
                      onOpenArtist={onOpenArtist}
                      onOpenAlbum={onOpenAlbum}
                    />
                  </div>
                )}
                {searchResults.artists.length > 0 && (
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Artists
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-xs">
                      {searchResults.artists.map((artist) => (
                        <button
                          key={artist.id}
                          type="button"
                          onClick={() => onOpenArtist(artist.id)}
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
                              View artist page
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {searchResults.albums.length > 0 && (
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
                      Albums
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-xs">
                      {searchResults.albums.map((album) => (
                        <button
                          key={album.id}
                          type="button"
                          onClick={() => onOpenAlbum(album.id)}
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
                {searchResults.tracks.length === 0 &&
                  searchResults.artists.length === 0 &&
                  searchResults.albums.length === 0 && (
                    <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center">
                      <p className="font-body text-body-sm text-dark-on-surface-variant">
                        Jamendo returned no tracks, artists or albums for this search.
                      </p>
                    </div>
                  )}
              </div>
            )}
          </section>
        )}

        {feedLoading && !feed && (
          <div className="flex items-center gap-gutter-sm p-4 rounded-xl bg-dark-surface-container clay-card text-dark-on-surface-variant">
            <Icon name="graphic_eq" size={18} className="text-dark-secondary animate-pulse" />
            <span className="font-body text-body-sm">
              Loading artists, albums and tracks from Jamendo...
            </span>
          </div>
        )}

        {feedError && !feed && (
          <div
            role="alert"
            className="flex items-start gap-gutter-sm p-3.5 rounded-xl bg-dark-error-container text-dark-on-error-container"
          >
            <Icon name="error_outline" size={18} className="mt-0.5 shrink-0" />
            <div className="flex flex-col gap-1 min-w-0">
              <p className="font-body text-body-sm">{feedError}</p>
              <button
                type="button"
                onClick={() => void loadFeed(false)}
                className="self-start font-label text-label-sm underline hover:no-underline"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {feed && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset px-3 py-2">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm">
                  <Icon name="auto_awesome" size={13} />
                  Auto-populated discovery
                </span>
                <span className="font-body text-body-sm text-dark-on-surface-variant">
                  {Number.isFinite(feed.generatedAt) &&
                  feed.generatedAt > 0 &&
                  Number.isFinite(feed.cacheTtlMs) &&
                  feed.cacheTtlMs > 0
                    ? `Updated ${relativeUpdated(feed.generatedAt)} · auto-refreshes every ${Math.round(feed.cacheTtlMs / 60000)} min · source: Jamendo`
                    : 'Just updated · Auto-refresh active'}
                </span>
              </div>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void loadFeed(true)}
                className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest font-label text-label-sm disabled:opacity-60"
              >
                <Icon name="refresh" size={14} />
                {refreshing ? 'Refreshing...' : 'Refresh now'}
              </button>
            </div>

            {feedError && (
              <div
                role="alert"
                className="flex items-center gap-gutter-sm p-2.5 rounded-xl bg-dark-error-container text-dark-on-error-container"
              >
                <Icon name="error_outline" size={16} className="shrink-0" />
                <p className="font-body text-body-sm">
                  {feedError} Showing the last successful discovery results.
                </p>
              </div>
            )}

            {/* Curated WryxHub playlists */}
            <section className="flex flex-col gap-gutter-sm">
              <SectionTitle
                icon="queue_music"
                title="Curated Playlists"
                subtitle="WryxHub editorial mixes built from eligible Jamendo tracks"
                badge="Curated by WryxHub"
              />
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-sm">
                {feed.curatedPlaylists.map((playlist) => {
                  const expanded = expandedCuratedId === playlist.id;
                  return (
                    <article
                      key={playlist.id}
                      className={`rounded-xl bg-dark-surface-container clay-card p-3 flex flex-col gap-gutter-xs border ${
                        expanded ? 'border-dark-secondary/60' : 'border-dark-outline-variant/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-gutter-xs">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-dark-primary-container/60 text-dark-primary flex items-center justify-center shrink-0">
                            <Icon name={playlist.icon} size={18} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-title text-title-md text-dark-on-surface truncate">
                              {playlist.name}
                            </h3>
                            <span className="font-body text-body-sm text-dark-on-surface-variant">
                              {playlist.tracks.length} tracks · tag: {playlist.tag}
                            </span>
                          </div>
                        </div>
                        <span className="px-1.5 py-0.5 rounded-md bg-dark-primary-container/40 text-dark-primary font-label text-label-sm shrink-0">
                          Curated
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-dark-on-surface-variant">
                        {playlist.description}
                      </p>
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <span className="font-label text-label-sm text-dark-on-surface-variant">
                          Tracks from Jamendo · grouped by WryxHub
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedCuratedId(expanded ? null : playlist.id)}
                          aria-expanded={expanded}
                          className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest font-label text-label-sm shrink-0"
                        >
                          <Icon name={expanded ? 'expand_less' : 'expand_more'} size={14} />
                          {expanded ? 'Hide tracks' : 'Show tracks'}
                        </button>
                      </div>
                      {expanded && (
                        <div className="pt-1 flex flex-col gap-gutter-xs">
                          {playlist.tracks.length === 0 ? (
                            <p className="p-3 rounded-xl bg-dark-surface-container-lowest clay-inset text-center font-body text-body-sm text-dark-on-surface-variant">
                              Jamendo returned no streamable tracks for this tag right now.
                            </p>
                          ) : (
                            <DiscoveryTrackList
                              tracks={playlist.tracks.map(displayFromJamendo)}
                              activeTrackId={activeTrackId}
                              isPlaying={isPlaying}
                              isLiked={isLiked}
                              onPlay={onPlayTrack}
                              onPlayNext={onPlayNext}
                              onToggleLike={onToggleLike}
                              onAddToPlaylist={handleAddDisplayToPlaylist}
                              onOpenArtist={onOpenArtist}
                              onOpenAlbum={onOpenAlbum}
                            />
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Popular tracks */}
            <section className="flex flex-col gap-gutter-sm">
              <SectionTitle
                icon="trending_up"
                title="Popular on Jamendo"
                subtitle="Most popular tracks this month"
              />
              {feed.popularTracks.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center">
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    Jamendo returned no streamable popular tracks right now.
                  </p>
                </div>
              ) : (
                <DiscoveryTrackList
                  tracks={feed.popularTracks.map(displayFromJamendo)}
                  activeTrackId={activeTrackId}
                  isPlaying={isPlaying}
                  isLiked={isLiked}
                  onPlay={onPlayTrack}
                  onPlayNext={onPlayNext}
                  onToggleLike={onToggleLike}
                  onAddToPlaylist={handleAddDisplayToPlaylist}
                  onOpenArtist={onOpenArtist}
                  onOpenAlbum={onOpenAlbum}
                />
              )}
            </section>

            {/* New releases */}
            <section className="flex flex-col gap-gutter-sm">
              <SectionTitle
                icon="fiber_new"
                title="New Releases"
                subtitle="Latest Jamendo uploads"
              />
              {feed.newReleases.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center">
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    Jamendo returned no streamable new releases right now.
                  </p>
                </div>
              ) : (
                <DiscoveryTrackList
                  tracks={feed.newReleases.map(displayFromJamendo)}
                  activeTrackId={activeTrackId}
                  isPlaying={isPlaying}
                  isLiked={isLiked}
                  onPlay={onPlayTrack}
                  onPlayNext={onPlayNext}
                  onToggleLike={onToggleLike}
                  onAddToPlaylist={handleAddDisplayToPlaylist}
                  onOpenArtist={onOpenArtist}
                  onOpenAlbum={onOpenAlbum}
                />
              )}
            </section>

            {/* Artists */}
            <section className="flex flex-col gap-gutter-sm">
              <SectionTitle
                icon="person"
                title="Artists"
                subtitle="Open an artist page for artwork, info and tracks"
              />
              {feed.artists.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center">
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    Jamendo returned no artists right now.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-gutter-xs">
                  {feed.artists.map((artist) => (
                    <button
                      key={artist.id}
                      type="button"
                      onClick={() => onOpenArtist(artist.id)}
                      className="p-2.5 rounded-xl bg-dark-surface-container clay-card flex flex-col items-center gap-gutter-xs text-center hover:bg-dark-surface-container-high/70 transition-colors"
                    >
                      <SafeImage
                        src={artist.image ?? ''}
                        alt={artist.name}
                        fallbackIcon="person"
                        className="w-16 h-16 rounded-full object-cover"
                      />
                      <span className="font-title text-title-sm text-dark-on-surface truncate w-full">
                        {artist.name}
                      </span>
                      <span className="font-label text-label-sm text-dark-secondary">
                        Artist page
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Albums */}
            <section className="flex flex-col gap-gutter-sm">
              <SectionTitle
                icon="album"
                title="Albums"
                subtitle="Open an album page for the tracklist and metadata"
              />
              {feed.albums.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center">
                  <p className="font-body text-body-sm text-dark-on-surface-variant">
                    Jamendo returned no albums right now.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-gutter-xs">
                  {feed.albums.map((album) => (
                    <button
                      key={album.id}
                      type="button"
                      onClick={() => onOpenAlbum(album.id)}
                      className="p-2.5 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-xs text-left hover:bg-dark-surface-container-high/70 transition-colors"
                    >
                      <SafeImage
                        src={album.image ?? ''}
                        alt={album.name}
                        fallbackIcon="album"
                        className="w-full aspect-square rounded-lg object-cover"
                      />
                      <span className="font-title text-title-sm text-dark-on-surface truncate">
                        {album.name}
                      </span>
                      <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                        {album.artist ?? 'Various artists'}
                        {album.releasedate ? ` · ${album.releasedate.slice(0, 4)}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    );
  };

  const renderArtist = () => {
    if (!jamendoApiConfigured) return <JamendoConfigNotice />;
    return (
      <div className="flex flex-col gap-gutter-md">
        <button
          type="button"
          onClick={onOpenDiscover}
          className="self-start inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm"
        >
          <Icon name="arrow_back" size={14} />
          Back to Discover
        </button>

        {artistLoading && (
          <div className="flex items-center gap-gutter-sm p-4 rounded-xl bg-dark-surface-container clay-card text-dark-on-surface-variant">
            <Icon name="graphic_eq" size={18} className="text-dark-secondary animate-pulse" />
            <span className="font-body text-body-sm">Loading artist from Jamendo...</span>
          </div>
        )}

        {artistError && !artistLoading && (
          <div
            role="alert"
            className="flex items-start gap-gutter-sm p-3.5 rounded-xl bg-dark-error-container text-dark-on-error-container"
          >
            <Icon name="error_outline" size={18} className="mt-0.5 shrink-0" />
            <div className="flex flex-col gap-1">
              <p className="font-body text-body-sm">{artistError}</p>
              <button
                type="button"
                onClick={() => onOpenDiscover()}
                className="self-start font-label text-label-sm underline hover:no-underline"
              >
                Back to Discover
              </button>
            </div>
          </div>
        )}

        {artistData && !artistLoading && !artistError && (
          <>
            <section className="rounded-2xl bg-gradient-to-r from-sky-pastel via-lavender-glow to-lilac-pastel clay-card p-4 flex flex-col md:flex-row items-start md:items-center gap-gutter-md">
              <SafeImage
                src={artistData.artist.image ?? ''}
                alt={artistData.artist.name}
                fallbackIcon="person"
                className="w-28 h-28 rounded-full object-cover shrink-0 ring-2 ring-dark-primary/40"
              />
              <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                <span className="self-start inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm">
                  <Icon name="person" size={13} />
                  Artist profile · Jamendo
                </span>
                <h1 className="font-headline text-headline-lg text-dark-on-surface break-words">
                  {artistData.artist.name}
                </h1>
                <div className="flex flex-wrap items-center gap-gutter-sm font-body text-body-sm text-dark-on-surface-variant">
                  <span>{artistData.tracks.length} tracks shown</span>
                  {artistData.artist.joindate && (
                    <span>Joined {artistData.artist.joindate.slice(0, 10)}</span>
                  )}
                  {artistData.artist.website && (
                    <a
                      href={artistData.artist.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-dark-secondary hover:underline"
                    >
                      Artist website
                    </a>
                  )}
                  {artistData.artist.shareUrl && (
                    <a
                      href={artistData.artist.shareUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-dark-secondary hover:underline"
                    >
                      View on Jamendo
                    </a>
                  )}
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-sm">
              <SectionTitle
                icon="music_note"
                title="Available Tracks"
                subtitle="Metadata and streams supplied by Jamendo"
              />
              <DiscoveryTrackList
                tracks={artistData.tracks.map(displayFromJamendo)}
                activeTrackId={activeTrackId}
                isPlaying={isPlaying}
                isLiked={isLiked}
                onPlay={onPlayTrack}
                onPlayNext={onPlayNext}
                onToggleLike={onToggleLike}
                onAddToPlaylist={handleAddDisplayToPlaylist}
                onOpenArtist={onOpenArtist}
                onOpenAlbum={onOpenAlbum}
                emptyText="Jamendo returned no tracks for this artist."
              />
            </section>
          </>
        )}
      </div>
    );
  };

  const renderAlbum = () => {
    if (!jamendoApiConfigured) return <JamendoConfigNotice />;
    return (
      <div className="flex flex-col gap-gutter-md">
        <button
          type="button"
          onClick={onOpenDiscover}
          className="self-start inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm"
        >
          <Icon name="arrow_back" size={14} />
          Back to Discover
        </button>

        {albumLoading && (
          <div className="flex items-center gap-gutter-sm p-4 rounded-xl bg-dark-surface-container clay-card text-dark-on-surface-variant">
            <Icon name="graphic_eq" size={18} className="text-dark-secondary animate-pulse" />
            <span className="font-body text-body-sm">Loading album from Jamendo...</span>
          </div>
        )}

        {albumError && !albumLoading && (
          <div
            role="alert"
            className="flex items-start gap-gutter-sm p-3.5 rounded-xl bg-dark-error-container text-dark-on-error-container"
          >
            <Icon name="error_outline" size={18} className="mt-0.5 shrink-0" />
            <div className="flex flex-col gap-1">
              <p className="font-body text-body-sm">{albumError}</p>
              <button
                type="button"
                onClick={() => onOpenDiscover()}
                className="self-start font-label text-label-sm underline hover:no-underline"
              >
                Back to Discover
              </button>
            </div>
          </div>
        )}

        {albumData && !albumLoading && !albumError && (
          <>
            <section className="rounded-2xl bg-gradient-to-r from-sky-pastel via-lavender-glow to-lilac-pastel clay-card p-4 flex flex-col md:flex-row items-start md:items-center gap-gutter-md">
              <SafeImage
                src={albumData.album.image ?? ''}
                alt={`${albumData.album.name} cover`}
                fallbackIcon="album"
                className="w-28 h-28 rounded-xl object-cover shrink-0 ring-2 ring-dark-primary/40"
              />
              <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                <span className="self-start inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-sm">
                  <Icon name="album" size={13} />
                  Album · Jamendo
                </span>
                <h1 className="font-headline text-headline-lg text-dark-on-surface break-words">
                  {albumData.album.name}
                </h1>
                <div className="flex flex-wrap items-center gap-gutter-sm font-body text-body-sm text-dark-on-surface-variant">
                  {albumData.album.artistId ? (
                    <button
                      type="button"
                      onClick={() => onOpenArtist(albumData.album.artistId!)}
                      className="text-dark-secondary hover:underline"
                    >
                      {albumData.album.artist ?? 'Unknown artist'}
                    </button>
                  ) : (
                    <span>{albumData.album.artist ?? 'Unknown artist'}</span>
                  )}
                  {formatReleaseDate(albumData.album.releasedate) && (
                    <span>{formatReleaseDate(albumData.album.releasedate)}</span>
                  )}
                  <span>
                    {albumData.tracks.length} track{albumData.tracks.length === 1 ? '' : 's'} ·{' '}
                    {sumDuration(albumData.tracks)}
                  </span>
                  {albumData.album.shareUrl && (
                    <a
                      href={albumData.album.shareUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-dark-secondary hover:underline"
                    >
                      View on Jamendo
                    </a>
                  )}
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-sm">
              <SectionTitle
                icon="format_list_numbered"
                title="Tracklist"
                subtitle="Metadata and streams supplied by Jamendo"
              />
              <DiscoveryTrackList
                tracks={albumData.tracks.map(displayFromJamendo)}
                activeTrackId={activeTrackId}
                isPlaying={isPlaying}
                isLiked={isLiked}
                onPlay={onPlayTrack}
                onPlayNext={onPlayNext}
                onToggleLike={onToggleLike}
                onAddToPlaylist={handleAddDisplayToPlaylist}
                onOpenArtist={onOpenArtist}
                onOpenAlbum={onOpenAlbum}
                emptyText="Jamendo returned no tracks for this album."
              />
            </section>
          </>
        )}
      </div>
    );
  };

  const renderPlaylistDetail = (playlist: MusicUserPlaylist) => {
    const tracks = playlist.tracks.map(displayFromSnapshot);
    return (
      <div className="flex flex-col gap-gutter-sm">
        <button
          type="button"
          onClick={() => setSelectedPlaylistId(null)}
          className="self-start inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-dark-surface-container clay-pill text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-sm"
        >
          <Icon name="arrow_back" size={14} />
          All personal playlists
        </button>

        <section className="rounded-xl bg-dark-surface-container clay-card p-3.5 flex flex-col gap-gutter-xs border border-dark-outline-variant/30">
          <div className="flex flex-wrap items-start justify-between gap-gutter-sm">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                <Icon name="person" size={13} />
                Your personal playlist · WryxHub
              </span>
              <h2 className="font-headline text-headline-lg text-dark-on-surface mt-1 break-words">
                {playlist.name}
              </h2>
              {playlist.description && (
                <p className="font-body text-body-sm text-dark-on-surface-variant">
                  {playlist.description}
                </p>
              )}
              <p className="font-body text-body-sm text-dark-on-surface-variant mt-1">
                {playlist.tracks.length} track{playlist.tracks.length === 1 ? '' : 's'}
                {tracks.length > 0 ? ` · ${sumDuration(tracks)}` : ''} · Stored in{' '}
                {libraryBackedByConvex ? 'your WryxHub Convex account' : 'this browser'}
              </p>
            </div>
            <div className="flex items-center gap-gutter-xs shrink-0">
              {tracks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayTrack(tracks[0])}
                  className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
                >
                  <Icon name="play_arrow" size={16} filled />
                  Play all
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingId(playlist.id);
                  setEditName(playlist.name);
                  setEditDesc(playlist.description ?? '');
                }}
                className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface hover:bg-dark-surface-container-highest font-label text-label-sm"
              >
                <Icon name="edit" size={14} />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(playlist.id)}
                className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-xl bg-dark-error-container text-dark-on-error-container clay-pill hover:opacity-90 font-label text-label-sm"
              >
                <Icon name="delete" size={14} />
                Delete
              </button>
            </div>
          </div>

          {editingId === playlist.id && (
            <form
              onSubmit={(e) => void saveEdit(e, playlist.id)}
              className="mt-2 p-3 rounded-xl bg-dark-surface-container-lowest clay-inset flex flex-col gap-gutter-xs"
            >
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="music-edit-playlist-name"
                  className="font-label text-label-sm text-dark-on-surface"
                >
                  Playlist name
                </label>
                <input
                  id="music-edit-playlist-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={80}
                  className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container clay-inset border-0 font-body text-body-sm text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="music-edit-playlist-desc"
                  className="font-label text-label-sm text-dark-on-surface"
                >
                  Description (optional)
                </label>
                <input
                  id="music-edit-playlist-desc"
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  maxLength={240}
                  className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container clay-inset border-0 font-body text-body-sm text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                />
              </div>
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="submit"
                  disabled={!editName.trim()}
                  className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-60"
                >
                  <Icon name="save" size={15} />
                  Save changes
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-gutter-md py-1.5 rounded-xl bg-dark-surface-container-high clay-pill text-dark-on-surface-variant font-label text-label-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {confirmDeleteId === playlist.id && (
            <div
              role="alert"
              className="mt-2 p-3 rounded-xl bg-dark-error-container text-dark-on-error-container flex flex-wrap items-center justify-between gap-gutter-sm"
            >
              <span className="font-body text-body-sm">
                Delete “{playlist.name}” and its {playlist.tracks.length} saved track
                {playlist.tracks.length === 1 ? '' : 's'}? This cannot be undone.
              </span>
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  disabled={deletingId === playlist.id}
                  onClick={() => void confirmDelete(playlist.id)}
                  className="px-gutter-sm py-1 rounded-lg bg-dark-error text-dark-on-error font-label text-label-sm disabled:opacity-60"
                >
                  {deletingId === playlist.id ? 'Deleting...' : 'Delete permanently'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container clay-pill text-dark-on-surface font-label text-label-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>

        <DiscoveryTrackList
          tracks={tracks}
          activeTrackId={activeTrackId}
          isPlaying={isPlaying}
          isLiked={isLiked}
          onPlay={onPlayTrack}
          onPlayNext={onPlayNext}
          onToggleLike={onToggleLike}
          onAddToPlaylist={handleAddDisplayToPlaylist}
          onRemove={(track) => void onRemoveFromPlaylist(playlist.id, track.id)}
          onOpenArtist={onOpenArtist}
          onOpenAlbum={onOpenAlbum}
          emptyText="No tracks in this playlist yet. Add tracks from Discover, Search or Liked Songs."
        />
      </div>
    );
  };

  const renderLibrary = () => {
    return (
      <div className="flex flex-col gap-gutter-md">
        <div className="rounded-xl bg-dark-surface-container clay-card p-3 flex flex-wrap items-center justify-between gap-gutter-sm border border-dark-outline-variant/30">
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              role="tab"
              aria-selected={libraryTab === 'liked'}
              onClick={() => {
                setLibraryTab('liked');
                setSelectedPlaylistId(null);
              }}
              className={navButtonClass(libraryTab === 'liked')}
            >
              <Icon name="favorite" size={14} filled={libraryTab === 'liked'} />
              Liked Songs
              <span className="font-mono text-mono-sm tabular-nums">({likedTracks.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={libraryTab === 'playlists'}
              onClick={() => setLibraryTab('playlists')}
              className={navButtonClass(libraryTab === 'playlists')}
            >
              <Icon name="queue_music" size={14} />
              Your Playlists
              <span className="font-mono text-mono-sm tabular-nums">({playlists.length})</span>
            </button>
          </div>
          <span className="font-body text-body-sm text-dark-on-surface-variant">
            {libraryStorageNote}
          </span>
        </div>

        {libraryTab === 'liked' && (
          <section className="flex flex-col gap-gutter-sm">
            <SectionTitle
              icon="favorite"
              title="Liked Songs Library"
              subtitle="Your own saved songs — stored separately from WryxHub curated mixes"
              badge="Personal"
            />
            <DiscoveryTrackList
              tracks={likedDisplayTracks}
              activeTrackId={activeTrackId}
              isPlaying={isPlaying}
              isLiked={isLiked}
              onPlay={onPlayTrack}
              onPlayNext={onPlayNext}
              onToggleLike={onToggleLike}
              onAddToPlaylist={handleAddDisplayToPlaylist}
              onOpenArtist={onOpenArtist}
              onOpenAlbum={onOpenAlbum}
              emptyText="No liked songs yet. Tap the heart on any track in Discover, Search, an artist or album page."
            />
          </section>
        )}

        {libraryTab === 'playlists' && (
          <section className="flex flex-col gap-gutter-sm">
            {selectedPlaylist ? (
              renderPlaylistDetail(selectedPlaylist)
            ) : (
              <>
                <SectionTitle
                  icon="queue_music"
                  title="Your Playlists"
                  subtitle="Personal playlists saved to your WryxHub library"
                  badge="Personal"
                />

                <form
                  onSubmit={(e) => void handleCreatePlaylist(e)}
                  className="rounded-xl bg-dark-surface-container clay-card p-3.5 flex flex-col gap-gutter-sm border border-dark-outline-variant/30"
                >
                  <h3 className="font-title text-title-md text-dark-on-surface">
                    Create a playlist
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="music-new-playlist-name"
                        className="font-label text-label-sm text-dark-on-surface"
                      >
                        Playlist name
                      </label>
                      <input
                        id="music-new-playlist-name"
                        type="text"
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        placeholder="e.g. Late night coding"
                        maxLength={80}
                        className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="music-new-playlist-desc"
                        className="font-label text-label-sm text-dark-on-surface"
                      >
                        Description (optional)
                      </label>
                      <input
                        id="music-new-playlist-desc"
                        type="text"
                        value={newPlaylistDesc}
                        onChange={(e) => setNewPlaylistDesc(e.target.value)}
                        placeholder="What is this playlist for?"
                        maxLength={240}
                        className="w-full px-gutter-md py-2 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={!newPlaylistName.trim() || creatingPlaylist}
                    className="self-start inline-flex items-center gap-1 px-gutter-md py-2 rounded-xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-60"
                  >
                    <Icon name="playlist_add" size={16} />
                    {creatingPlaylist ? 'Creating...' : 'Create playlist'}
                  </button>
                </form>

                {playlists.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-dark-surface-container-lowest clay-inset text-center flex flex-col items-center gap-gutter-xs">
                    <Icon name="queue_music" size={22} className="text-dark-secondary" />
                    <p className="font-title text-title-sm text-dark-on-surface">
                      No personal playlists yet
                    </p>
                    <p className="font-body text-body-sm text-dark-on-surface-variant">
                      Create one above, or use the playlist button on any track to start a new
                      playlist.
                    </p>
                  </div>
                ) : (
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                    {playlists.map((playlist) => (
                      <li
                        key={playlist.id}
                        className="p-3 rounded-xl bg-dark-surface-container clay-card flex flex-col gap-gutter-sm border border-dark-outline-variant/30"
                      >
                        {editingId === playlist.id ? (
                          <form
                            onSubmit={(e) => void saveEdit(e, playlist.id)}
                            className="flex flex-col gap-gutter-xs"
                          >
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              maxLength={80}
                              aria-label="Playlist name"
                              className="w-full px-gutter-md py-1.5 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                            />
                            <input
                              type="text"
                              value={editDesc}
                              onChange={(e) => setEditDesc(e.target.value)}
                              maxLength={240}
                              aria-label="Playlist description"
                              placeholder="Description (optional)"
                              className="w-full px-gutter-md py-1.5 rounded-xl bg-dark-surface-container-lowest clay-inset border-0 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-dark-secondary/60"
                            />
                            <div className="flex items-center gap-gutter-xs">
                              <button
                                type="submit"
                                disabled={!editName.trim()}
                                className="px-gutter-sm py-1 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm disabled:opacity-60"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface-variant font-label text-label-sm"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex items-start justify-between gap-gutter-sm">
                            <button
                              type="button"
                              onClick={() => setSelectedPlaylistId(playlist.id)}
                              className="flex flex-col gap-0.5 min-w-0 text-left flex-1"
                            >
                              <span className="inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded-md bg-dark-tertiary-container text-dark-on-tertiary-container font-label text-label-sm">
                                <Icon name="queue_music" size={12} />
                                WryxHub playlist
                              </span>
                              <span className="font-title text-title-md text-dark-on-surface truncate">
                                {playlist.name}
                              </span>
                              {playlist.description && (
                                <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                                  {playlist.description}
                                </span>
                              )}
                              <span className="font-body text-body-sm text-dark-on-surface-variant">
                                {playlist.tracks.length} track
                                {playlist.tracks.length === 1 ? '' : 's'}
                              </span>
                            </button>
                            <div className="flex items-center gap-gutter-xs shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditing(playlist)}
                                aria-label={`Edit ${playlist.name}`}
                                title="Edit / rename"
                                className="w-7 h-7 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center"
                              >
                                <Icon name="edit" size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(playlist.id)}
                                aria-label={`Delete ${playlist.name}`}
                                title="Delete playlist"
                                className="w-7 h-7 rounded-lg bg-dark-surface-container-high clay-pill text-dark-on-surface-variant hover:text-dark-error flex items-center justify-center"
                              >
                                <Icon name="delete" size={14} />
                              </button>
                            </div>
                          </div>
                        )}

                        {confirmDeleteId === playlist.id && editingId !== playlist.id && (
                          <div
                            role="alert"
                            className="p-2.5 rounded-xl bg-dark-error-container text-dark-on-error-container flex flex-wrap items-center justify-between gap-gutter-xs"
                          >
                            <span className="font-body text-body-sm">
                              Delete “{playlist.name}”?
                            </span>
                            <div className="flex items-center gap-gutter-xs">
                              <button
                                type="button"
                                disabled={deletingId === playlist.id}
                                onClick={() => void confirmDelete(playlist.id)}
                                className="px-gutter-sm py-1 rounded-lg bg-dark-error text-dark-on-error font-label text-label-sm disabled:opacity-60"
                              >
                                {deletingId === playlist.id ? 'Deleting...' : 'Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-gutter-sm py-1 rounded-lg bg-dark-surface-container clay-pill text-dark-on-surface font-label text-label-sm"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {playlist.tracks.length > 0 && editingId !== playlist.id && (
                          <button
                            type="button"
                            onClick={() => setSelectedPlaylistId(playlist.id)}
                            className="self-start inline-flex items-center gap-1 font-label text-label-sm text-dark-secondary hover:underline"
                          >
                            <Icon name="playlist_play" size={14} />
                            Open playlist ({playlist.tracks.length})
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        )}
      </div>
    );
  };

  return (
    <MotionMain
      aria-label="WryxHub music discovery"
      className="lg:col-span-2 h-full flex flex-col min-w-0 overflow-hidden gap-gutter-sm"
    >
      <TopHeader
        searchPlaceholder={
          mode === 'discover'
            ? 'Search Jamendo tracks, artists and albums...'
            : 'Search...'
        }
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        notificationCount={notificationCount}
        onClearNotifications={onClearNotifications}
        onOpenMembers={() => onNavigate('party')}
        onStartMeeting={onStartMeeting}
      />

      <div className="rounded-xl bg-dark-surface-container-low clay-card px-gutter-md py-2 flex flex-wrap items-center justify-between gap-gutter-xs">
        <div className="flex items-center gap-gutter-xs overflow-x-auto">
          <button
            type="button"
            onClick={() => onNavigate('music')}
            className={navButtonClass(false)}
          >
            <Icon name="music_note" size={14} />
            Music Lounge
          </button>
          <button
            type="button"
            onClick={onOpenDiscover}
            className={navButtonClass(mode === 'discover' || mode === 'artist' || mode === 'album')}
          >
            <Icon name="travel_explore" size={14} />
            Discover
          </button>
          <button
            type="button"
            onClick={onOpenLibrary}
            className={navButtonClass(mode === 'library')}
          >
            <Icon name="library_music" size={14} />
            Liked Songs &amp; Playlists
          </button>
        </div>
        <span className="font-body text-body-sm text-dark-on-surface-variant">
          Catalogue: Jamendo (Creative Commons) · Curated mixes are WryxHub editorial groups
        </span>
      </div>

      <section
        aria-label="Music discovery content"
        className="flex-1 min-h-0 overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        {mode === 'discover' && renderDiscover()}
        {mode === 'artist' && renderArtist()}
        {mode === 'album' && renderAlbum()}
        {mode === 'library' && renderLibrary()}
      </section>
    </MotionMain>
  );
};
