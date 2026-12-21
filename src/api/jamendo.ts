import type {
  JamendoAlbum,
  JamendoArtist,
  JamendoTrack,
} from '../../shared/jamendo';

/**
 * Browser client for the Jamendo routes in `convex/jamendo.ts`.
 *
 * Kept separate from `src/api/client.ts` so the Jamendo integration stays
 * isolated. Like the rest of the REST client it is active only when
 * `VITE_API_BASE_URL` points at the Convex `.convex.site` origin (or a domain
 * that proxies `/api/*` to it). No Jamendo credential ever reaches the browser.
 */

function cleanBase(value: string | undefined): string {
  return (value ?? '').trim().replace(/\/+$/, '');
}

function deriveConvexSite(convexUrl: string | undefined): string {
  const raw = cleanBase(convexUrl);
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (!/\.convex\.cloud$/i.test(url.hostname)) return '';
    return `${url.protocol}//${url.hostname.replace(/\.convex\.cloud$/i, '.convex.site')}`;
  } catch {
    return '';
  }
}

// Prefer an explicit base; otherwise fall back to the linked Convex site URL
// (derived from VITE_CONVEX_URL when needed). In production the Vercel rewrite
// `/api/music/jamendo/*` can also serve the same-origin relative path.
const BASE =
  cleanBase(import.meta.env.VITE_API_BASE_URL) ||
  cleanBase(import.meta.env.VITE_CONVEX_SITE_URL) ||
  deriveConvexSite(import.meta.env.VITE_CONVEX_URL);
const ALLOW_RELATIVE_BASE = Boolean(import.meta.env.PROD);

export const jamendoApiConfigured = BASE.length > 0 || ALLOW_RELATIVE_BASE;

export class JamendoApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'JamendoApiError';
    this.status = status;
    this.code = code;
  }
}

export type JamendoSearchType = 'tracks' | 'artists' | 'albums' | 'all';

export interface JamendoSearchResponse {
  query: string;
  type: JamendoSearchType | 'all';
  limit: number;
  offset: number;
  hasMore: boolean;
  total: number;
  tracks: JamendoTrack[];
  artists: JamendoArtist[];
  albums: JamendoAlbum[];
}

export interface JamendoArtistResponse {
  artist: JamendoArtist;
  tracks: JamendoTrack[];
}

export interface JamendoAlbumResponse {
  album: JamendoAlbum;
  tracks: JamendoTrack[];
}

export interface JamendoStreamResponse {
  id: string;
  title: string;
  artist: string;
  streamAllowed: boolean;
  streamUrl: string;
  downloadAllowed: boolean;
  downloadUrl: string | null;
  license: {
    ccurl: string | null;
    nonCommercial: boolean;
    noDerivatives: boolean;
    shareAlike: boolean;
  };
}

export interface JamendoStatusResponse {
  provider: string;
  configured: boolean;
  oauthRequired: boolean;
  endpoints: string[];
}

export interface JamendoCuratedPlaylist {
  id: string;
  name: string;
  description: string;
  vibe: JamendoTrack['vibe'];
  icon: string;
  /** Clearly marks this as a WryxHub-curated group, not a Jamendo playlist. */
  curatedBy: 'WryxHub';
  provider: 'jamendo';
  tag: string;
  tracks: JamendoTrack[];
}

export interface JamendoDiscoverResponse {
  generatedAt: number;
  expiresAt: number;
  cacheTtlMs: number;
  provider: 'jamendo';
  cached: boolean;
  stale: boolean;
  curatedPlaylists: JamendoCuratedPlaylist[];
  popularTracks: JamendoTrack[];
  newReleases: JamendoTrack[];
  artists: JamendoArtist[];
  albums: JamendoAlbum[];
}

async function request<T>(path: string): Promise<T> {
  if (!BASE && !ALLOW_RELATIVE_BASE) {
    throw new JamendoApiError(
      'Music discovery is not configured. Set VITE_API_BASE_URL to the Convex .convex.site origin (or a domain proxying /api to it).',
      0,
      'not_configured',
    );
  }

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new JamendoApiError('Could not reach the music API.', 0, 'network_error');
  }

  const body = (await response.json().catch(() => null)) as
    | T
    | { error?: string; code?: string }
    | null;

  if (!response.ok) {
    const failure = body as { error?: string; code?: string } | null;
    throw new JamendoApiError(
      failure?.error ?? `Music API request failed (${response.status})`,
      response.status,
      failure?.code ?? 'error',
    );
  }

  return body as T;
}

/** Client-side memo keeps rapid tab switches from re-hitting the API. */
const CLIENT_DISCOVERY_TTL_MS = 5 * 60 * 1000;
let discoveryMemo: { data: JamendoDiscoverResponse; fetchedAt: number } | null = null;

async function fetchDiscover(force: boolean): Promise<JamendoDiscoverResponse> {
  const now = Date.now();
  if (
    !force &&
    discoveryMemo &&
    now - discoveryMemo.fetchedAt < CLIENT_DISCOVERY_TTL_MS &&
    discoveryMemo.data.expiresAt > now
  ) {
    return discoveryMemo.data;
  }
  const data = await request<JamendoDiscoverResponse>(
    `/api/music/jamendo/discover${force ? '?refresh=1' : ''}`,
  );
  discoveryMemo = { data, fetchedAt: Date.now() };
  return data;
}

export const jamendoApi = {
  status: () => request<JamendoStatusResponse>('/api/music/jamendo/status'),

  /**
   * Auto-populated discovery feed. Results are cached client-side for 5 minutes
   * and server-side for 10 minutes; `refresh: true` forces a server rebuild.
   */
  discover: (options?: { refresh?: boolean }) => fetchDiscover(Boolean(options?.refresh)),

  search: (params: {
    q: string;
    type?: JamendoSearchType;
    limit?: number;
    offset?: number;
    tag?: string;
  }) => {
    const query = new URLSearchParams();
    query.set('q', params.q);
    if (params.type) query.set('type', params.type);
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    if (params.tag) query.set('tag', params.tag);
    return request<JamendoSearchResponse>(
      `/api/music/jamendo/search?${query.toString()}`,
    );
  },

  track: (id: string) =>
    request<{ track: JamendoTrack }>(
      `/api/music/jamendo/tracks/${encodeURIComponent(id)}`,
    ),

  stream: (id: string) =>
    request<JamendoStreamResponse>(
      `/api/music/jamendo/tracks/${encodeURIComponent(id)}/stream`,
    ),

  artist: (id: string) =>
    request<JamendoArtistResponse>(
      `/api/music/jamendo/artists/${encodeURIComponent(id)}`,
    ),

  album: (id: string) =>
    request<JamendoAlbumResponse>(
      `/api/music/jamendo/albums/${encodeURIComponent(id)}`,
    ),
};
