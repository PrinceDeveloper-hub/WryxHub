/**
 * Pure Jamendo API mapping + licensing rules.
 *
 * Shared by the Convex HTTP handler (`convex/jamendo.ts`) and the browser music
 * UI (`src/api/jamendo.ts`, `src/components/music/JamendoSearchPanel.tsx`).
 * Keep this module dependency-free and side-effect-free so `node:test` can
 * import it directly (same pattern as `shared/participantResolver.ts`).
 *
 * Jamendo API reference: https://developer.jamendo.com/v3.0
 *
 * Auth note: every endpoint used here is a public *read* method and only needs
 * `client_id`. OAuth (`client_secret` + `access_token`) is only required to
 * read/write a Jamendo user's private data (favorites, playlists) and is
 * intentionally NOT used.
 */

export const JAMENDO_API_BASE = "https://api.jamendo.com/v3.0";
export const JAMENDO_MAX_LIMIT = 200;
export const JAMENDO_DEFAULT_LIMIT = 24;

/** Mirrors `MusicVibe` in `src/types.ts`. */
export type JamendoVibe = "lofi" | "synthwave" | "raid" | "ambient";

export interface RawJamendoTrack {
  id: string;
  name: string;
  duration: number;
  artist_id?: string;
  artist_name?: string;
  album_id?: string;
  album_name?: string;
  license_ccurl?: string;
  releasedate?: string;
  album_image?: string;
  image?: string;
  audio?: string;
  audiodownload?: string;
  audiodownload_allowed?: boolean | string;
  shareurl?: string;
  shorturl?: string;
  musicinfo?: {
    speed?: string;
    tags?: {
      genres?: string[];
      instruments?: string[];
      vartags?: string[];
    };
  };
  licenses?: {
    ccnc?: string;
    ccnd?: string;
    ccsa?: string;
    prolicensing?: string;
    probackground?: string;
  };
}

export interface RawJamendoArtist {
  id: string;
  name: string;
  website?: string;
  joindate?: string;
  image?: string;
  shareurl?: string;
  shorturl?: string;
}

export interface RawJamendoAlbum {
  id: string;
  name: string;
  artist_id?: string;
  artist_name?: string;
  releasedate?: string;
  image?: string;
  shareurl?: string;
  shorturl?: string;
  zip_allowed?: boolean;
}

export interface JamendoTrack {
  id: string;
  title: string;
  artist: string;
  artistId: string | null;
  /** `null` for Jamendo singles (album_id / album_name are empty strings). */
  album: string | null;
  albumId: string | null;
  durationSec: number;
  coverImage: string | null;
  releasedate: string | null;
  shareUrl: string | null;
  genres: string[];
  vibe: JamendoVibe;
  licenseCcurl: string | null;
  /** Creative Commons Non-Commercial flag from Jamendo's `licenses` block. */
  nonCommercial: boolean;
  noDerivatives: boolean;
  shareAlike: boolean;
  /**
   * True only when the Jamendo API returned a stream URL on its own storage
   * host. Playback is never synthesised or proxied from another source.
   */
  streamAllowed: boolean;
  /** Present only when `streamAllowed` is true. */
  streamUrl: string | null;
  /** Jamendo only permits downloads when the artist opted in. */
  downloadAllowed: boolean;
  downloadUrl: string | null;
}

export interface JamendoArtist {
  id: string;
  name: string;
  image: string | null;
  website: string | null;
  joindate: string | null;
  shareUrl: string | null;
}

export interface JamendoAlbum {
  id: string;
  name: string;
  artist: string | null;
  artistId: string | null;
  releasedate: string | null;
  image: string | null;
  shareUrl: string | null;
}

/**
 * Compact, DB-safe representation of a Jamendo track.
 *
 * Stored in WryxHub's own database (`musicLikes`, `musicPlaylistTracks`) and
 * passed to the player. Every field originates from a Jamendo API response;
 * nothing here is generated or invented client-side.
 */
export interface JamendoTrackSnapshot {
  id: string;
  title: string;
  artist: string;
  artistId: string | null;
  album: string | null;
  albumId: string | null;
  coverImage: string | null;
  durationSec: number;
  vibe: JamendoVibe;
  streamUrl: string | null;
  nonCommercial: boolean;
  licenseCcurl: string | null;
}

/**
 * WryxHub-curated discovery playlist definition.
 *
 * These are *WryxHub* editorial groups, clearly distinct from user playlists
 * and from any external provider's own playlists: each one simply queries the
 * Jamendo catalogue by tag and shows whatever eligible records Jamendo returns.
 */
export interface CuratedMusicPlaylist {
  id: string;
  name: string;
  description: string;
  /** Single Jamendo tag used for the catalogue query. */
  tag: string;
  /** Preferred WryxHub vibe for tracks in this section. */
  vibe: JamendoVibe;
  icon: string;
}

export const CURATED_MUSIC_PLAYLISTS: readonly CuratedMusicPlaylist[] = [
  {
    id: "chill",
    name: "Chill",
    description: "Low-key ambient and downtempo cuts for winding down.",
    tag: "chillout",
    vibe: "ambient",
    icon: "self_improvement",
  },
  {
    id: "electronic",
    name: "Electronic",
    description: "Synths, electro and electronic beats from the open catalogue.",
    tag: "electronic",
    vibe: "synthwave",
    icon: "graphic_eq",
  },
  {
    id: "rock",
    name: "Rock",
    description: "Guitars, drums and high-energy rock tracks.",
    tag: "rock",
    vibe: "raid",
    icon: "bolt",
  },
  {
    id: "instrumental",
    name: "Instrumental",
    description: "Instrumental compositions without vocals — focus-friendly.",
    tag: "instrumental",
    vibe: "lofi",
    icon: "piano",
  },
  {
    id: "workout",
    name: "Workout",
    description: "Upbeat, driving tracks to keep your training moving.",
    tag: "dance",
    vibe: "raid",
    icon: "fitness_center",
  },
];

/** How many tracks each curated section shows. */
export const CURATED_PLAYLIST_TRACK_LIMIT = 12;

/** Prefix that keeps Jamendo tracks distinct from WryxHub synth/upload track ids. */
export const JAMENDO_TRACK_ID_PREFIX = "jamendo-";

/** Stable music-library / player id for a Jamendo track. */
export function jamendoLibraryTrackId(track: Pick<JamendoTrack, "id"> | string): string {
  const raw = typeof track === "string" ? track : track.id;
  return raw.startsWith(JAMENDO_TRACK_ID_PREFIX) ? raw : `${JAMENDO_TRACK_ID_PREFIX}${raw}`;
}

/** Extract the numeric Jamendo id used by the API from a library/player id. */
export function jamendoNumericTrackId(id: string): string {
  return id.startsWith(JAMENDO_TRACK_ID_PREFIX)
    ? id.slice(JAMENDO_TRACK_ID_PREFIX.length)
    : id;
}

/** Snapshot a normalized Jamendo track for storage or playback. */
export function snapshotJamendoTrack(track: JamendoTrack): JamendoTrackSnapshot {
  return {
    id: jamendoLibraryTrackId(track),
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

/**
 * Rebuild a displayable track from a stored snapshot (liked songs / playlists).
 * Playability still depends on a valid cached stream URL; the app refreshes the
 * URL from the backend before playing a saved track when possible.
 */
export function jamendoTrackFromSnapshot(snapshot: JamendoTrackSnapshot): JamendoTrack {
  const streamUrl = isAllowedStreamUrl(snapshot.streamUrl) ? snapshot.streamUrl : null;
  return {
    id: snapshot.id,
    title: snapshot.title,
    artist: snapshot.artist,
    artistId: snapshot.artistId,
    album: snapshot.album,
    albumId: snapshot.albumId,
    durationSec: snapshot.durationSec,
    coverImage: snapshot.coverImage,
    releasedate: null,
    shareUrl: null,
    genres: [],
    vibe: snapshot.vibe,
    licenseCcurl: snapshot.licenseCcurl,
    nonCommercial: snapshot.nonCommercial,
    noDerivatives: false,
    shareAlike: false,
    streamAllowed: Boolean(streamUrl),
    streamUrl,
    downloadAllowed: false,
    downloadUrl: null,
  };
}

function cleanString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function truthyFlag(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}

function parseHttpsUrl(value: unknown): URL | null {
  const raw = cleanString(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function isJamendoHost(hostname: string): boolean {
  return /(^|\.)jamendo\.com$/i.test(hostname);
}

/**
 * Jamendo serves streams from `https://prod-1.storage.jamendo.com/?trackid=...`.
 * Only https URLs on a jamendo.com host are accepted so a malformed or spoofed
 * API payload can never point the player at an arbitrary origin.
 */
export function isAllowedStreamUrl(value: unknown): boolean {
  const url = parseHttpsUrl(value);
  if (!url) return false;
  if (!isJamendoHost(url.hostname)) return false;
  return url.searchParams.has("trackid");
}

/** Downloads live under `/download/...` and are gated by `audiodownload_allowed`. */
export function isAllowedDownloadUrl(value: unknown): boolean {
  const url = parseHttpsUrl(value);
  if (!url) return false;
  if (!isJamendoHost(url.hostname)) return false;
  return url.pathname.startsWith("/download/");
}

/** Artwork must come from Jamendo's own image host over https. */
export function safeJamendoImage(value: unknown): string | null {
  const url = parseHttpsUrl(value);
  if (!url || !isJamendoHost(url.hostname)) return null;
  return url.toString();
}

/**
 * Creative Commons / Jamendo licence URLs are plain http or https metadata.
 * Kept as informational strings; playback and downloads are gated separately.
 */
export function safeLicenseUrl(value: unknown): string | null {
  const raw = cleanString(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Jamendo track search caps `limit` at 200. Clamp client input so an
 * unauthenticated caller cannot ask for `limit=all` or a negative page size.
 */
export function clampJamendoLimit(
  value: unknown,
  fallback = JAMENDO_DEFAULT_LIMIT,
): number {
  const parsed =
    typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(JAMENDO_MAX_LIMIT, Math.trunc(parsed));
}

export function clampJamendoOffset(value: unknown): number {
  const parsed =
    typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.trunc(parsed);
}

const VIBE_GENRE_TOKENS: Record<JamendoVibe, readonly string[]> = {
  lofi: ["lofi", "lo-fi", "chillhop", "trip-hop", "triphop"],
  raid: [
    "metal",
    "rock",
    "punk",
    "hardcore",
    "drumandbass",
    "dnb",
    "dubstep",
    "breakbeat",
    "rap",
    "trap",
    "hiphop",
    "hip-hop",
    "grime",
    "industrial",
    "ebm",
  ],
  synthwave: [
    "synthwave",
    "synth",
    "electro",
    "electronic",
    "electronica",
    "techno",
    "trance",
    "house",
    "edm",
    "dance",
    "chiptune",
    "idm",
    "bigbeat",
  ],
  ambient: [
    "ambient",
    "chillout",
    "chill-out",
    "chill",
    "downtempo",
    "relaxation",
    "relaxing",
    "meditation",
    "classical",
    "soundtrack",
    "newage",
    "new-age",
    "drone",
    "easy",
  ],
};

const VIBE_PRIORITY: readonly JamendoVibe[] = ["lofi", "raid", "synthwave", "ambient"];

function matchesToken(tag: string, token: string): boolean {
  return tag === token || tag.startsWith(token);
}

/**
 * Map Jamendo genre tags onto WryxHub's four playlist vibes.
 *
 * Order matters: a `["hiphop", "lofi"]` track is Lo-Fi Focus, not Raid Hype.
 * When no genre matches, Jamendo's `musicinfo.speed` buckets the track, and
 * anything still unknown falls back to Ambient (the gentlest default).
 */
export function mapJamendoVibe(
  genres: readonly string[] | undefined,
  speed?: string,
): JamendoVibe {
  const tags = (genres ?? [])
    .map((genre) => genre.trim().toLowerCase())
    .filter(Boolean);

  for (const vibe of VIBE_PRIORITY) {
    if (
      tags.some((tag) => VIBE_GENRE_TOKENS[vibe].some((token) => matchesToken(tag, token)))
    ) {
      return vibe;
    }
  }

  const normalizedSpeed = cleanString(speed)?.toLowerCase();
  if (normalizedSpeed === "veryhigh" || normalizedSpeed === "high") return "raid";
  if (normalizedSpeed === "medium") return "synthwave";
  return "ambient";
}

export function normalizeJamendoTrack(raw: RawJamendoTrack): JamendoTrack {
  const genres = (raw.musicinfo?.tags?.genres ?? [])
    .map((genre) => genre.trim())
    .filter(Boolean);

  const streamUrl = isAllowedStreamUrl(raw.audio) ? (raw.audio as string).trim() : null;
  const downloadAllowed =
    truthyFlag(raw.audiodownload_allowed) && isAllowedDownloadUrl(raw.audiodownload);
  const duration = Number(raw.duration);

  return {
    id: String(raw.id),
    title: cleanString(raw.name) ?? "Untitled",
    artist: cleanString(raw.artist_name) ?? "Unknown artist",
    artistId: cleanString(raw.artist_id),
    album: cleanString(raw.album_name),
    albumId: cleanString(raw.album_id),
    durationSec: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : 0,
    coverImage: safeJamendoImage(raw.album_image) ?? safeJamendoImage(raw.image),
    releasedate: cleanString(raw.releasedate),
    shareUrl: parseHttpsUrl(raw.shareurl)?.toString() ?? null,
    genres,
    vibe: mapJamendoVibe(genres, raw.musicinfo?.speed),
    licenseCcurl: safeLicenseUrl(raw.license_ccurl),
    nonCommercial: truthyFlag(raw.licenses?.ccnc),
    noDerivatives: truthyFlag(raw.licenses?.ccnd),
    shareAlike: truthyFlag(raw.licenses?.ccsa),
    streamAllowed: Boolean(streamUrl),
    streamUrl,
    downloadAllowed,
    downloadUrl: downloadAllowed ? (raw.audiodownload as string).trim() : null,
  };
}

export function normalizeJamendoArtist(raw: RawJamendoArtist): JamendoArtist {
  return {
    id: String(raw.id),
    name: cleanString(raw.name) ?? "Unknown artist",
    image: safeJamendoImage(raw.image),
    website: parseHttpsUrl(raw.website)?.toString() ?? null,
    joindate: cleanString(raw.joindate),
    shareUrl: parseHttpsUrl(raw.shareurl)?.toString() ?? null,
  };
}

export function normalizeJamendoAlbum(raw: RawJamendoAlbum): JamendoAlbum {
  return {
    id: String(raw.id),
    name: cleanString(raw.name) ?? "Untitled album",
    artist: cleanString(raw.artist_name),
    artistId: cleanString(raw.artist_id),
    releasedate: cleanString(raw.releasedate),
    image: safeJamendoImage(raw.image),
    shareUrl: parseHttpsUrl(raw.shareurl)?.toString() ?? null,
  };
}
