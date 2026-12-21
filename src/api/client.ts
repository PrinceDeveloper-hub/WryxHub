import type {
  ChatMessage,
  DiscoverCrew,
  InboxMessage,
  UserSettings,
  ZoneItem,
} from '@/types';
import { edgeFunctionUrl, edgeHeaders } from '@/lib/supabase/api';
import { supabaseConfigured } from '@/lib/supabase/client';

/**
 * Thin HTTP client for the separated API routes. The Study Zone file list is
 * served by the Supabase `study-files` Edge Function; other routes remain
 * available behind `VITE_API_BASE_URL` (a domain proxying `/api/*`). Without
 * either, API calls are skipped and local demo state is used.
 */

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export const apiEnabled = BASE.length > 0 || supabaseConfigured;

/**
 * The current HTTP handler for POST /api/zones/study/ai-tutor returns 501.
 * Keep the UI honest until that endpoint is implemented, then flip this flag.
 */
export const studyAiTutorAvailable = false;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  path: string,
  init: RequestInit & { json?: unknown } = {}
): Promise<T> {
  if (!apiEnabled) throw new ApiError('API is not configured (VITE_API_BASE_URL)', 0);
  const { json, ...rest } = init;
  const response = await fetch(`${BASE}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(rest.headers ?? {}),
    },
    body: json === undefined ? rest.body : JSON.stringify(json),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new ApiError(detail || `Request failed (${response.status})`, response.status);
  }
  return (await response.json()) as T;
}

// ------------------------------------------------------------------- pages
export const overview = {
  get: () =>
    request<{ zones: unknown[]; inboxThreads: number; unread: number }>('/api/overview'),
};

export const inbox = {
  list: () => request<{ threads: InboxMessage[] }>('/api/inbox'),
  update: (threadId: string, patch: { muted?: boolean }) =>
    request<{ ok: true }>('/api/inbox', { method: 'PATCH', json: patch }).then((r) => ({
      ...r,
      threadId,
    })),
};

export const discover = { list: () => request<{ crews: DiscoverCrew[] }>('/api/discover') };
export const crew = {
  list: () => request<{ crews: DiscoverCrew[] }>('/api/crew'),
  create: (body: { name: string; category: string }) =>
    request<{ id: string }>('/api/crew', { method: 'POST', json: body }),
};
export const streams = { list: () => request<{ streams: unknown[]; replays: unknown[] }>('/api/streams') };
export const music = { list: () => request<{ tracks: unknown[] }>('/api/music') };
export const settings = {
  get: () => request<{ settings: UserSettings | null }>('/api/settings'),
  update: (patch: Partial<UserSettings>) =>
    request<{ ok: true }>('/api/settings', { method: 'PATCH', json: patch }),
};
export const admin = {
  get: () => request<Record<string, unknown>>('/api/admin'),
  post: (action: string, payload: Record<string, unknown>) =>
    request<{ ok: true }>('/api/admin', { method: 'POST', json: { action, ...payload } }),
};

// ------------------------------------------------------------------- zones
export const zones = {
  /** GET /api/zones/[zoneId]/messages */
  messages: (zoneId: string, channel?: string) =>
    request<{ zoneId: string; messages: ChatMessage[] }>(
      `/api/zones/${encodeURIComponent(zoneId)}/messages${
        channel ? `?channel=${encodeURIComponent(channel)}` : ''
      }`
    ),
  /** POST /api/zones/[zoneId]/messages */
  sendMessage: (
    zoneId: string,
    body: { channelId?: string; text: string; authorName: string; authorAvatar?: string }
  ) =>
    request<{ id: string }>(`/api/zones/${encodeURIComponent(zoneId)}/messages`, {
      method: 'POST',
      json: body,
    }),
  /** GET /api/zones/[zoneId]/settings */
  settings: (zoneId: string) =>
    request<{ zoneId: string; zone: ZoneItem }>(
      `/api/zones/${encodeURIComponent(zoneId)}/settings`
    ),
  /** PATCH /api/zones/[zoneId]/settings */
  updateSettings: (zoneId: string, patch: Record<string, unknown>) =>
    request<{ ok: true }>(`/api/zones/${encodeURIComponent(zoneId)}/settings`, {
      method: 'PATCH',
      json: patch,
    }),
};

export const gaming = {
  parties: () => request<{ parties: unknown[] }>('/api/zones/gaming/parties'),
  createParty: (body: Record<string, unknown>) =>
    request<{ id: string }>('/api/zones/gaming/parties', { method: 'POST', json: body }),
};

export const study = {
  files: async (zoneSlug = 'study') => {
    if (supabaseConfigured) {
      const response = await fetch(
        `${edgeFunctionUrl('study-files')}?zone=${encodeURIComponent(zoneSlug)}`,
        { headers: { Accept: 'application/json', ...(await edgeHeaders()) } },
      );
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new ApiError(detail || `Request failed (${response.status})`, response.status);
      }
      return (await response.json()) as { files: unknown[] };
    }
    return request<{ files: unknown[] }>(
      `/api/zones/study/files?zone=${encodeURIComponent(zoneSlug)}`,
    );
  },
  askTutor: (body: { question: string; fileIds?: string[]; mode?: string }) =>
    request<{ answer: string }>('/api/zones/study/ai-tutor', { method: 'POST', json: body }),
};

export const devZone = {
  /** POST /api/zones/dev/wryxos/init — Dev Zone only. */
  initWryxOs: () =>
    request<{ ok: boolean; module: string; exports: string[] }>(
      '/api/zones/dev/wryxos/init',
      { method: 'POST', json: {} }
    ),
};
