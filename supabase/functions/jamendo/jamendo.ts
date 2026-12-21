import { httpAction, internalMutation, internalQuery } from "../_shared/stub.ts";
import { v } from "../_shared/stub.ts";
const handlerRefs: Record<string, any> = {}; const internal = { jamendo: new Proxy({}, { get: (_t, prop) => ({ handler: (ctx: any, args: any) => (handlerRefs[String(prop)] as any).handler(ctx, args) }) }) };
import {
  CURATED_MUSIC_PLAYLISTS,
  CURATED_PLAYLIST_TRACK_LIMIT,
  JAMENDO_API_BASE,
  clampJamendoLimit,
  clampJamendoOffset,
  normalizeJamendoAlbum,
  normalizeJamendoArtist,
  normalizeJamendoTrack,
  type JamendoAlbum,
  type JamendoArtist,
  type JamendoTrack,
  type RawJamendoAlbum,
  type RawJamendoArtist,
  type RawJamendoTrack,
} from "../_shared/jamendo.ts";

/**
 * Jamendo music integration — self-contained module.
 *
 * All Jamendo networking, credential handling and response shaping lives here
 * (plus the pure rules in `shared/jamendo.ts`). The only hook into the rest of
 * the Convex backend is the single route registration in `convex/http.ts`.
 *
 * Served at `https://<deployment>.convex.site/api/music/jamendo/...`:
 *
 *   GET /api/music/jamendo/status
 *   GET /api/music/jamendo/discover
 *   GET /api/music/jamendo/search?q=&type=tracks|artists|albums|all&limit=&offset=&tag=
 *   GET /api/music/jamendo/tracks/:id
 *   GET /api/music/jamendo/tracks/:id/stream
 *   GET /api/music/jamendo/artists/:id
 *   GET /api/music/jamendo/albums/:id
 *   GET /api/music/jamendo/callback   (OAuth redirect landing — OAuth unused)
 *
 * Auth: Jamendo public read endpoints require `client_id` only. `JAMENDO_CLIENT_ID`
 * is a server-side Convex deployment variable and is never returned to clients.
 * `JAMENDO_CLIENT_SECRET` is NOT read here: it is only needed for the OAuth grant
 * flow, which is not implemented because WryxHub never writes a Jamendo user's
 * private data.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

class JamendoError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "JamendoError";
    this.status = status;
    this.code = code;
  }
}

type JamendoParams = Record<string, string | number | undefined>;

interface JamendoEnvelope {
  headers?: {
    status?: string;
    code?: number;
    error_message?: string;
    warnings?: string;
    results_count?: number;
    /** Present when `fullcount=1`; Jamendo sends it as a number or a string. */
    results_fullcount?: number | string;
  };
  results?: unknown[];
}

/**
 * Absolute match count for a search. Jamendo only includes `results_fullcount`
 * when `fullcount=1` is passed, otherwise fall back to the returned row count.
 */
function totalCount(headers: JamendoEnvelope["headers"], fallback: number): number {
  const raw = headers?.results_fullcount;
  if (raw === undefined || raw === null) return fallback;
  const parsed = typeof raw === "number" ? raw : Number.parseInt(String(raw), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clientId(): string | null {
  const value = process.env.JAMENDO_CLIENT_ID?.trim();
  return value && value.length > 0 ? value : null;
}

function numericId(raw: string): string {
  const id = decodeURIComponent(raw).trim();
  if (!/^\d+$/.test(id)) {
    throw new JamendoError("Invalid Jamendo id", 400, "invalid_id");
  }
  return id;
}

async function jamendoRequest(
  path: string,
  params: JamendoParams,
): Promise<{ results: unknown[]; headers: JamendoEnvelope["headers"] }> {
  const id = clientId();
  if (!id) {
    throw new JamendoError(
      "Jamendo is not configured. Set JAMENDO_CLIENT_ID on the Convex deployment.",
      503,
      "not_configured",
    );
  }

  const url = new URL(`${JAMENDO_API_BASE}/${path}/`);
  url.searchParams.set("client_id", id);
  url.searchParams.set("format", "json");
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    url.searchParams.set(key, String(value));
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  } catch {
    throw new JamendoError("Could not reach the Jamendo API", 502, "upstream_unreachable");
  }

  if (!response.ok) {
    throw new JamendoError(
      `Jamendo API returned HTTP ${response.status}`,
      502,
      "upstream_error",
    );
  }

  const body = (await response.json().catch(() => null)) as JamendoEnvelope | null;
  if (!body || body.headers?.status !== "success") {
    throw new JamendoError(
      body?.headers?.error_message?.trim() || "Jamendo API request failed",
      502,
      "upstream_error",
    );
  }

  return { results: Array.isArray(body.results) ? body.results : [], headers: body.headers };
}

const TRACK_DETAIL_PARAMS: JamendoParams = {
  include: "licenses+musicinfo",
  audioformat: "mp32",
  imagesize: 300,
  type: "single albumtrack",
};

async function fetchTracks(params: JamendoParams) {
  const { results, headers } = await jamendoRequest("tracks", params);
  const tracks = (results as RawJamendoTrack[]).map(normalizeJamendoTrack);
  return { tracks, total: totalCount(headers, tracks.length) };
}

async function fetchTrack(id: string): Promise<JamendoTrack> {
  const { results } = await jamendoRequest("tracks", { ...TRACK_DETAIL_PARAMS, id, limit: 1 });
  const raw = results[0] as RawJamendoTrack | undefined;
  if (!raw) throw new JamendoError("Track not found", 404, "not_found");
  return normalizeJamendoTrack(raw);
}

async function searchJamendoTracks(q: string, tag: string, limit: number, offset: number) {
  const params: JamendoParams = {
    ...TRACK_DETAIL_PARAMS,
    limit,
    offset,
    fullcount: 1,
  };
  if (q) {
    params.search = q;
  } else if (tag) {
    params.fuzzytags = tag;
  } else {
    params.order = "popularity_month";
  }
  return fetchTracks(params);
}

async function searchJamendoArtists(q: string, limit: number, offset: number) {
  const params: JamendoParams = { limit, offset, fullcount: 1 };
  if (q) params.namesearch = q;
  else params.order = "popularity_month";
  const { results, headers } = await jamendoRequest("artists", params);
  const artists = (results as RawJamendoArtist[]).map(normalizeJamendoArtist);
  return { artists, total: totalCount(headers, artists.length) };
}

async function searchJamendoAlbums(q: string, limit: number, offset: number) {
  const params: JamendoParams = { limit, offset, fullcount: 1 };
  if (q) params.namesearch = q;
  else params.order = "popularity_month";
  const { results, headers } = await jamendoRequest("albums", params);
  const albums = (results as RawJamendoAlbum[]).map(normalizeJamendoAlbum);
  return { albums, total: totalCount(headers, albums.length) };
}

async function handleSearch(url: URL) {
  const q = (url.searchParams.get("q") ?? url.searchParams.get("query") ?? "").trim();
  const tag = (url.searchParams.get("tag") ?? "").trim();
  const requested = (url.searchParams.get("type") ?? "tracks").toLowerCase();
  const type = ["tracks", "artists", "albums", "all"].includes(requested)
    ? requested
    : "tracks";
  const limit = clampJamendoLimit(url.searchParams.get("limit"));
  const offset = clampJamendoOffset(url.searchParams.get("offset"));

  const tracks: JamendoTrack[] = [];
  const artists: JamendoArtist[] = [];
  const albums: JamendoAlbum[] = [];
  let total = 0;

  if (type === "tracks" || type === "all") {
    const found = await searchJamendoTracks(q, tag, limit, offset);
    tracks.push(...found.tracks);
    total = Math.max(total, found.total);
  }
  if (type === "artists" || type === "all") {
    const found = await searchJamendoArtists(q, limit, offset);
    artists.push(...found.artists);
    total = Math.max(total, found.total);
  }
  if (type === "albums" || type === "all") {
    const found = await searchJamendoAlbums(q, limit, offset);
    albums.push(...found.albums);
    total = Math.max(total, found.total);
  }

  return {
    query: q,
    type,
    limit,
    offset,
    hasMore: total > offset + limit,
    total,
    tracks,
    artists,
    albums,
  };
}

const DISCOVERY_CACHE_TTL_MS = 10 * 60 * 1000;
const DISCOVERY_CACHE_KEY = "discover";

interface DiscoveryPayload {
  generatedAt: number;
  expiresAt: number;
  cacheTtlMs: number;
  provider: "jamendo";
  curatedPlaylists: Array<{
    id: string;
    name: string;
    description: string;
    vibe: string;
    icon: string;
    curatedBy: "WryxHub";
    provider: "jamendo";
    tag: string;
    tracks: JamendoTrack[];
  }>;
  popularTracks: JamendoTrack[];
  newReleases: JamendoTrack[];
  artists: JamendoArtist[];
  albums: JamendoAlbum[];
}

/**
 * Persisted discovery cache. Convex HTTP action isolates do not keep module
 * globals between requests, so the feed is cached in a small table for the
 * same 10-minute TTL. The payload is stored as JSON text; rows are keyed by a
 * single constant key.
 */
export const readDiscoveryCache = internalQuery({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db
      .query("musicDiscoveryCache")
      .withIndex("by_key", (q) => q.eq("key", DISCOVERY_CACHE_KEY))
      .unique();
    if (!row) return null;
    return {
      payload: row.payload,
      generatedAt: row.generatedAt,
      expiresAt: row.expiresAt,
    };
  },
});

export const writeDiscoveryCache = internalMutation({
  args: {
    payload: v.string(),
    generatedAt: v.number(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("musicDiscoveryCache")
      .withIndex("by_key", (q) => q.eq("key", DISCOVERY_CACHE_KEY))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        payload: args.payload,
        generatedAt: args.generatedAt,
        expiresAt: args.expiresAt,
      });
    } else {
      await ctx.db.insert("musicDiscoveryCache", {
        key: DISCOVERY_CACHE_KEY,
        payload: args.payload,
        generatedAt: args.generatedAt,
        expiresAt: args.expiresAt,
      });
    }
  },
});

type DiscoveryCacheRow = {
  payload: string;
  generatedAt: number;
  expiresAt: number;
};

function parseCachedDiscovery(raw: string): DiscoveryPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<DiscoveryPayload> | null;
    if (
      !parsed ||
      parsed.provider !== "jamendo" ||
      typeof parsed.generatedAt !== "number" ||
      typeof parsed.expiresAt !== "number" ||
      !Array.isArray(parsed.curatedPlaylists) ||
      !Array.isArray(parsed.popularTracks) ||
      !Array.isArray(parsed.newReleases) ||
      !Array.isArray(parsed.artists) ||
      !Array.isArray(parsed.albums)
    ) {
      return null;
    }
    return parsed as DiscoveryPayload;
  } catch {
    return null;
  }
}

/** Fallback used by local harnesses/tests without an ActionCtx. */
let discoveryCache: { data: DiscoveryPayload; expiresAt: number } | null = null;
let discoveryInFlight: Promise<DiscoveryPayload> | null = null;

/**
 * Build the discovery feed from live Jamendo responses only: curated WryxHub
 * tag playlists, popular tracks, new releases, artists and albums. Nothing is
 * synthesised or cached from a non-Jamendo source.
 */
async function buildDiscover(): Promise<DiscoveryPayload> {
  const curatedLimit = Math.min(48, CURATED_PLAYLIST_TRACK_LIMIT * 2);
  const [curatedPlaylists, popular, fresh, artistsFound, albumsFound] = await Promise.all([
    Promise.all(
      CURATED_MUSIC_PLAYLISTS.map(async (playlist) => {
        const { tracks } = await fetchTracks({
          ...TRACK_DETAIL_PARAMS,
          fuzzytags: playlist.tag,
          order: "popularity_month",
          limit: curatedLimit,
        });
        // Only expose tracks Jamendo actually returned with a licensed stream.
        const eligible = tracks
          .filter((track) => track.streamAllowed)
          .slice(0, CURATED_PLAYLIST_TRACK_LIMIT);
        return {
          id: playlist.id,
          name: playlist.name,
          description: playlist.description,
          vibe: playlist.vibe,
          icon: playlist.icon,
          /** Editorial grouping by WryxHub, not a Jamendo-owned playlist. */
          curatedBy: "WryxHub" as const,
          provider: "jamendo" as const,
          tag: playlist.tag,
          tracks: eligible,
        };
      }),
    ),
    fetchTracks({ ...TRACK_DETAIL_PARAMS, order: "popularity_month", limit: 16 }),
    fetchTracks({ ...TRACK_DETAIL_PARAMS, order: "releasedate_desc", limit: 12 }),
    searchJamendoArtists("", 12, 0),
    searchJamendoAlbums("", 12, 0),
  ]);

  const generatedAt = Date.now();
  return {
    generatedAt,
    expiresAt: generatedAt + DISCOVERY_CACHE_TTL_MS,
    cacheTtlMs: DISCOVERY_CACHE_TTL_MS,
    provider: "jamendo" as const,
    curatedPlaylists,
    popularTracks: popular.tracks.filter((track) => track.streamAllowed),
    newReleases: fresh.tracks.filter((track) => track.streamAllowed),
    artists: artistsFound.artists,
    albums: albumsFound.albums,
  };
}

/**
 * Discovery results are cached for 10 minutes in the `musicDiscoveryCache`
 * table (and in module memory for local harnesses); requests arriving after
 * `expiresAt` refresh automatically and concurrent callers in the same isolate
 * share one upstream fan-out. `?refresh=1` forces a rebuild. If Jamendo fails
 * while an expired snapshot exists, the stale snapshot is served instead.
 */
async function handleDiscover(
  url: URL,
  ctx?: { runQuery: Function; runMutation: Function },
) {
  const force = ["1", "true"].includes((url.searchParams.get("refresh") ?? "").toLowerCase());
  const now = Date.now();

  let persisted: DiscoveryCacheRow | null = null;
  if (ctx) {
    try {
      persisted = (await ctx.runQuery(internal.jamendo.readDiscoveryCache, {})) as
        | DiscoveryCacheRow
        | null;
    } catch (error) {
      console.error("[jamendo] failed to read discovery cache", error);
    }
  }
  const persistedData = persisted ? parseCachedDiscovery(persisted.payload) : null;
  const memoryData = discoveryCache?.data ?? null;
  const cachedData = persistedData ?? memoryData;
  const cachedExpiresAt = persistedData
    ? persisted!.expiresAt
    : discoveryCache?.expiresAt ?? 0;

  if (!force && cachedData && cachedExpiresAt > now) {
    return { ...cachedData, cached: true, stale: false };
  }
  if (force) {
    discoveryCache = null;
  } else if (discoveryInFlight) {
    const data = await discoveryInFlight;
    return { ...data, cached: true, stale: false };
  }

  const attempt = buildDiscover();
  if (!force) discoveryInFlight = attempt;
  try {
    const data = await attempt;
    discoveryCache = { data, expiresAt: data.expiresAt };
    if (ctx) {
      try {
        await ctx.runMutation(internal.jamendo.writeDiscoveryCache, {
          payload: JSON.stringify(data),
          generatedAt: data.generatedAt,
          expiresAt: data.expiresAt,
        });
      } catch (error) {
        console.error("[jamendo] failed to persist discovery cache", error);
      }
    }
    return { ...data, cached: false, stale: false };
  } catch (error) {
    if (!force && cachedData) {
      return { ...cachedData, cached: true, stale: true };
    }
    throw error;
  } finally {
    if (discoveryInFlight === attempt) discoveryInFlight = null;
  }
}

async function handleArtist(id: string) {
  const { results } = await jamendoRequest("artists", { id, limit: 1 });
  const raw = results[0] as RawJamendoArtist | undefined;
  if (!raw) throw new JamendoError("Artist not found", 404, "not_found");
  const artist = normalizeJamendoArtist(raw);
  const { tracks } = await fetchTracks({
    ...TRACK_DETAIL_PARAMS,
    artist_id: id,
    limit: 24,
    order: "popularity_total",
  });
  return { artist, tracks };
}

async function handleAlbum(id: string) {
  const { results } = await jamendoRequest("albums", { id, limit: 1 });
  const raw = results[0] as RawJamendoAlbum | undefined;
  if (!raw) throw new JamendoError("Album not found", 404, "not_found");
  const album = normalizeJamendoAlbum(raw);
  const { tracks } = await fetchTracks({
    ...TRACK_DETAIL_PARAMS,
    album_id: id,
    limit: 50,
  });
  return { album, tracks };
}

async function handleStream(id: string) {
  const track = await fetchTrack(id);
  if (!track.streamAllowed || !track.streamUrl) {
    throw new JamendoError(
      "Jamendo did not provide a licensed stream URL for this track.",
      403,
      "stream_not_permitted",
    );
  }
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    streamAllowed: true,
    streamUrl: track.streamUrl,
    downloadAllowed: track.downloadAllowed,
    downloadUrl: track.downloadUrl,
    license: {
      ccurl: track.licenseCcurl,
      nonCommercial: track.nonCommercial,
      noDerivatives: track.noDerivatives,
      shareAlike: track.shareAlike,
    },
  };
}

function handleStatus() {
  return {
    provider: "jamendo",
    configured: Boolean(clientId()),
    oauthRequired: false,
    endpoints: [
      "GET /api/music/jamendo/status",
      "GET /api/music/jamendo/discover",
      "GET /api/music/jamendo/search?q=&type=tracks|artists|albums|all&limit=&offset=&tag=",
      "GET /api/music/jamendo/tracks/:id",
      "GET /api/music/jamendo/tracks/:id/stream",
      "GET /api/music/jamendo/artists/:id",
      "GET /api/music/jamendo/albums/:id",
    ],
  };
}

/**
 * Landing point for `JAMENDO_REDIRECT_URI`. Jamendo only redirects here if an
 * OAuth authorize request is made, which this integration never does: public
 * read endpoints authenticate with `client_id` alone. The route exists so the
 * registered redirect URL resolves to an honest answer instead of a 404.
 */
function handleCallback(url: URL) {
  const error = url.searchParams.get("error");
  return {
    ok: !error,
    oauthRequired: false,
    detail:
      "Jamendo public read endpoints authenticate with client_id only. OAuth is only required to access a Jamendo user's private data, which WryxHub does not do, so no authorization code was exchanged and no token is stored.",
    receivedAuthorizationCode: Boolean(url.searchParams.get("code")),
    error: error ?? null,
  };
}

/**
 * Single GET dispatcher for the `/api/music/jamendo/` prefix. Convex's
 * `httpRouter` matches path prefixes, not parameterised paths, so the resource
 * is read from the URL segments here (same approach as the zone dispatcher in
 * `convex/http.ts`).
 */
export async function handleJamendoRequest(
  request: Request,
  ctx?: { runQuery: Function; runMutation: Function },
): Promise<Response> {
  const url = new URL(request.url);
  const segments = url.pathname.split("/").filter(Boolean);
  // ['api', 'music', 'jamendo', ...rest]
  const rest = segments.slice(3);

  try {
    if (rest.length === 0) return json(handleStatus());

    const [head, id, tail] = rest;

    if (head === "status") return json(handleStatus());
    if (head === "callback") return json(handleCallback(url));
    if (head === "discover") return json(await handleDiscover(url, ctx));
    if (head === "search") return json(await handleSearch(url));

    if (head === "tracks" && id) {
      const trackId = numericId(id);
      if (tail === "stream") return json(await handleStream(trackId));
      return json({ track: await fetchTrack(trackId) });
    }

    if (head === "artists" && id) {
      return json(await handleArtist(numericId(id)));
    }

    if (head === "albums" && id) {
      return json(await handleAlbum(numericId(id)));
    }

    return json({ error: "Not found", code: "not_found" }, 404);
  } catch (error) {
    if (error instanceof JamendoError) {
      return json({ error: error.message, code: error.code }, error.status);
    }
    console.error("[jamendo] unexpected error", error);
    return json({ error: "Unexpected Jamendo error", code: "internal_error" }, 500);
  }
}

/**
 * Read the current playback position for the given owner key.
 */
export const readPlaybackPosition = internalQuery({
  args: {
    ownerKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = args.ownerKey ?? "";
    const row = await ctx.db
      .query("musicPlaybackState")
      .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
      .unique();
    if (!row) return { currentTrackId: null, currentTimeSec: 0, updatedAt: 0 };
    return { currentTrackId: row.currentTrackId, currentTimeSec: row.currentTimeSec, updatedAt: row.updatedAt };
  },
});

/**
 * Write the current playback position for the given owner key.
 */
export const writePlaybackPosition = internalMutation({
  args: {
    ownerKey: v.optional(v.string()),
    currentTrackId: v.optional(v.string()),
    currentTimeSec: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const ownerKey = args.ownerKey ?? "";
    if (!ownerKey) throw new Error("Owner key required to update playback position");
    const now = Date.now();
    const existing = await ctx.db
      .query("musicPlaybackState")
      .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        currentTrackId: args.currentTrackId ?? existing.currentTrackId,
        currentTimeSec: args.currentTimeSec ?? existing.currentTimeSec,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("musicPlaybackState", {
        ownerKey,
        currentTrackId: args.currentTrackId ?? "",
        currentTimeSec: args.currentTimeSec ?? 0,
        updatedAt: now,
      });
    }
    return { ok: true };
  },
});

/**
 * Convex HTTP action wrapper. `handleJamendoRequest` is exported separately so
 * the routing + upstream logic can be exercised locally without deploying.
 */
export const jamendoGet = httpAction(async (ctx, request) =>
  handleJamendoRequest(request, ctx),
);

handlerRefs.readDiscoveryCache = readDiscoveryCache;
handlerRefs.writeDiscoveryCache = writeDiscoveryCache;
handlerRefs.readPlaybackPosition = readPlaybackPosition;
handlerRefs.writePlaybackPosition = writePlaybackPosition;
