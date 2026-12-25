import type { WorkspaceScreen } from '@/types';

/**
 * One place that maps screens (what a view renders) to URLs (what the browser
 * shows). Every page and every zone has its own path, so a refresh, a shared
 * link or the back button always lands on the same screen.
 */

/** Paths that do not depend on the current zone or replay. */
export const PAGE_PATHS = {
  overview: '/overview',
  inbox: '/inbox',
  friends: '/friends',
  discover: '/discover',
  party: '/party',
  streams: '/streams',
  streamSetup: '/streams/setup',
  music: '/music',
  musicDiscover: '/music/discover',
  musicLibrary: '/music/library',
  devZone: '/dev-zone',
  designZone: '/design-zone',
  videoCall: '/call',
  directCall: '/call/direct',
  settings: '/settings',
  login: '/login',
  signup: '/signup',
} as const;

export const ADMIN_PATHS: Record<string, WorkspaceScreen> = {
  '/admin': 'admin-overview',
  '/admin/users': 'admin-users',
  '/admin/moderation': 'admin-moderation',
  '/admin/streams': 'admin-streams',
};

export interface PathContext {
  /** Slug of the zone to open; falls back to `general`. */
  zoneSlug?: string;
  /** Replay clip to open on the replay player. */
  replayId?: string;
  /** Stream external id for the live watch page (`/streams/live/<externalId>`). */
  externalId?: string;
  /** Party room to open on the party room screen. */
  partyId?: string;
  /** Jamendo artist id for the music artist page. */
  artistId?: string;
  /** Jamendo album id for the music album page. */
  albumId?: string;
}

/** The URL for a screen. `dashboard` and `replay-player` need a context. */
export function screenPath(screen: WorkspaceScreen, ctx: PathContext = {}): string {
  switch (screen) {
    case 'dashboard': {
      const slug = ctx.zoneSlug || 'general';
      return `/zones/${slug}`;
    }
    case 'replay-player':
      return `/streams/${ctx.replayId || 'rep-1'}`;
    case 'live-watch':
      return `/streams/live/${ctx.externalId || ''}`;
    case 'stream-setup':
      return PAGE_PATHS.streamSetup;
    case 'direct-call':
      return PAGE_PATHS.directCall;
    case 'video-call':
      return PAGE_PATHS.videoCall;
    case 'party-room':
      return ctx.partyId ? `/party/${ctx.partyId}` : PAGE_PATHS.party;
    case 'dev-zone':
      return PAGE_PATHS.devZone;
    case 'design-zone':
      return PAGE_PATHS.designZone;
    case 'sign-in':
      return PAGE_PATHS.login;
    case 'sign-up':
      return PAGE_PATHS.signup;
    case 'friends':
      return PAGE_PATHS.friends;
    case 'music-discover':
      return PAGE_PATHS.musicDiscover;
    case 'music-library':
      return PAGE_PATHS.musicLibrary;
    case 'music-artist':
      return ctx.artistId ? `/music/artists/${ctx.artistId}` : PAGE_PATHS.music;
    case 'music-album':
      return ctx.albumId ? `/music/albums/${ctx.albumId}` : PAGE_PATHS.music;
    case 'admin-overview':
      return '/admin';
    case 'admin-users':
      return '/admin/users';
    case 'admin-moderation':
      return '/admin/moderation';
    case 'admin-streams':
      return '/admin/streams';
    default:
      return PAGE_PATHS[screen];
  }
}

export function zonePath(zone: { slug: string }): string {
  return `/zones/${zone.slug}`;
}

export interface RouteTarget {
  screen: WorkspaceScreen;
  /** Zone id resolved from the URL slug, when the URL names a zone. */
  zoneId?: string;
  replayId?: string;
  /** Party external id resolved from /party/<id>, when the URL names one. */
  partyId?: string;
  /** Jamendo artist id for the music artist screen. */
  artistId?: string;
  /** Jamendo album id for the music album screen. */
  albumId?: string;
  /** Stream external id resolved from /streams/live/<externalId>. */
  externalId?: string;
}

const PATH_TO_SCREEN: Record<string, WorkspaceScreen> = {
  [PAGE_PATHS.overview]: 'overview',
  [PAGE_PATHS.inbox]: 'inbox',
  [PAGE_PATHS.friends]: 'friends',
  [PAGE_PATHS.discover]: 'discover',
  [PAGE_PATHS.party]: 'party',
  [PAGE_PATHS.streams]: 'streams',
  [PAGE_PATHS.streamSetup]: 'stream-setup',
  [PAGE_PATHS.music]: 'music',
  [PAGE_PATHS.musicDiscover]: 'music-discover',
  [PAGE_PATHS.musicLibrary]: 'music-library',
  [PAGE_PATHS.devZone]: 'dev-zone',
  [PAGE_PATHS.designZone]: 'design-zone',
  [PAGE_PATHS.videoCall]: 'video-call',
  [PAGE_PATHS.directCall]: 'direct-call',
  [PAGE_PATHS.settings]: 'settings',
};

/**
 * Turns a pathname into the screen to show, or `null` when the path is not a
 * workspace page (the router then shows the 404 page).
 */
export function resolveRoute(
  pathname: string,
  zones: { id: string; slug: string; name: string }[]
): RouteTarget | null {
  const path = pathname.replace(/\/+$/, '') || '/';

  if (ADMIN_PATHS[path]) return { screen: ADMIN_PATHS[path] };
  if (PATH_TO_SCREEN[path]) return { screen: PATH_TO_SCREEN[path] };

  // /music/artists/<id>
  const musicArtistMatch = /^\/music\/artists\/(\d+)$/.exec(path);
  if (musicArtistMatch) {
    return { screen: 'music-artist', artistId: musicArtistMatch[1] };
  }
  const musicAlbumMatch = /^\/music\/albums\/(\d+)$/.exec(path);
  if (musicAlbumMatch) {
    return { screen: 'music-album', albumId: musicAlbumMatch[1] };
  }

  // /streams/live/<externalId> opens a live watch page.
  const liveMatch = /^\/streams\/live\/([^/]+)$/.exec(path);
  if (liveMatch) {
    return { screen: 'live-watch', externalId: decodeURIComponent(liveMatch[1]) };
  }

  // /streams/setup opens streamer setup.
  if (path === PAGE_PATHS.streamSetup) return { screen: 'stream-setup' };

  // /streams/<replayId> opens that replay.
  const replayMatch = /^\/streams\/([^/]+)$/.exec(path);
  if (replayMatch) {
    return { screen: 'replay-player', replayId: decodeURIComponent(replayMatch[1]) };
  }

  // /party/<partyId> opens that party room; /crew is the legacy crew hub URL.
  const partyMatch = /^\/party\/([^/]+)$/.exec(path);
  if (partyMatch) {
    return { screen: 'party-room', partyId: decodeURIComponent(partyMatch[1]) };
  }
  if (path === '/crew' || path === '/parties') return { screen: 'party' };

  // /zones/<slug>
  const zoneMatch = /^\/zones\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (zoneMatch) {
    const slug = decodeURIComponent(zoneMatch[1]);
    const zone = zones.find((candidate) => candidate.slug === slug);
    if (!zone) return null;
    const sectionKey = zoneMatch[2];
    if (sectionKey && slug === 'study') return null;
    const opensDevVm = zone.id === 'dev' || zone.name.trim().toLowerCase() === 'dev';
    const opensDesignStudio =
      zone.id === 'design' || zone.name.trim().toLowerCase() === 'design';
    return {
      screen: opensDevVm ? 'dev-zone' : opensDesignStudio ? 'design-zone' : 'dashboard',
      zoneId: zone.id,
    };
  }

  // Legacy URLs from the single-screen app.
  if (path === '/app') return { screen: 'overview' };
  const legacy = /^\/app\/zones\/([^/]+)$/.exec(path);
  if (legacy) {
    const slug = decodeURIComponent(legacy[1]);
    const zone = zones.find((candidate) => candidate.slug === slug);
    if (!zone) return null;
    const opensDevVm = zone.id === 'dev' || zone.name.trim().toLowerCase() === 'dev';
    const opensDesignStudio =
      zone.id === 'design' || zone.name.trim().toLowerCase() === 'design';
    return {
      screen: opensDevVm ? 'dev-zone' : opensDesignStudio ? 'design-zone' : 'dashboard',
      zoneId: zone.id,
    };
  }

  return null;
}

/** True for /admin, /admin/users, ... */
export function isAdminPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === '/admin' || path.startsWith('/admin/');
}

/** Order used by the sidebar: zones first, then the main pages. */
export const ZONE_ROUTE_PATTERN = '/zones/:zoneSlug';
