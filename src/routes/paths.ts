import type { WorkspaceScreen } from '@/types';
import type { StudySection } from '@/components/study/StudySectionTabs';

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
  crew: '/crew',
  streams: '/streams',
  music: '/music',
  devZone: '/dev-zone',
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

/** Study Zone sub-tabs get their own URLs under the zone. */
export const STUDY_SECTION_PATHS: Record<string, StudySection> = {
  chat: 'chat',
  files: 'files',
  'ai-tutor': 'tutor',
  center: 'center',
};

export interface PathContext {
  /** Slug of the zone to open; falls back to `general`. */
  zoneSlug?: string;
  /** Replay clip to open on the replay player. */
  replayId?: string;
  /** Study Zone sub-tab used by the Study pages. */
  studySection?: StudySection;
}

/** The URL for a screen. `dashboard` and `replay-player` need a context. */
export function screenPath(screen: WorkspaceScreen, ctx: PathContext = {}): string {
  switch (screen) {
    case 'dashboard': {
      const slug = ctx.zoneSlug || 'general';
      if (ctx.studySection && ctx.studySection !== 'chat') {
        const section =
          Object.keys(STUDY_SECTION_PATHS).find(
            (key) => STUDY_SECTION_PATHS[key] === ctx.studySection
          ) ?? 'chat';
        return `/zones/${slug}/${section}`;
      }
      return `/zones/${slug}`;
    }
    case 'replay-player':
      return `/streams/${ctx.replayId || 'rep-1'}`;
    case 'direct-call':
      return PAGE_PATHS.directCall;
    case 'video-call':
      return PAGE_PATHS.videoCall;
    case 'dev-zone':
      return PAGE_PATHS.devZone;
    case 'sign-in':
      return PAGE_PATHS.login;
    case 'sign-up':
      return PAGE_PATHS.signup;
    case 'friends':
      return PAGE_PATHS.friends;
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
  studySection?: StudySection;
}

const PATH_TO_SCREEN: Record<string, WorkspaceScreen> = {
  [PAGE_PATHS.overview]: 'overview',
  [PAGE_PATHS.inbox]: 'inbox',
  [PAGE_PATHS.friends]: 'friends',
  [PAGE_PATHS.discover]: 'discover',
  [PAGE_PATHS.crew]: 'crew',
  [PAGE_PATHS.streams]: 'streams',
  [PAGE_PATHS.music]: 'music',
  [PAGE_PATHS.devZone]: 'dev-zone',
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

  // /streams/<replayId> opens that replay.
  const replayMatch = /^\/streams\/([^/]+)$/.exec(path);
  if (replayMatch) {
    return { screen: 'replay-player', replayId: decodeURIComponent(replayMatch[1]) };
  }

  // /zones/<slug> and /zones/study/<section>
  const zoneMatch = /^\/zones\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (zoneMatch) {
    const slug = decodeURIComponent(zoneMatch[1]);
    const zone = zones.find((candidate) => candidate.slug === slug);
    if (!zone) return null;
    const sectionKey = zoneMatch[2];
    const studySection =
      slug === 'study' && sectionKey ? STUDY_SECTION_PATHS[sectionKey] : undefined;
    if (sectionKey && !studySection && slug === 'study') return null;
    const opensDevVm = zone.id === 'dev' || zone.name.trim().toLowerCase() === 'dev';
    return {
      screen: opensDevVm ? 'dev-zone' : 'dashboard',
      zoneId: zone.id,
      studySection,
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
    return { screen: opensDevVm ? 'dev-zone' : 'dashboard', zoneId: zone.id };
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
