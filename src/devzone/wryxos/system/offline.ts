//! WryxOS Offline Support
//!
//! Service Worker registration, cache management, offline detection,
//! and background sync for WryxOS applications.

export interface OfflineConfig {
  cacheName: string;
  cacheVersion: number;
  assetsToCache: string[];
  strategies: CacheStrategyConfig[];
  maxCacheSize: number;
  backgroundSyncEnabled: boolean;
}

export type CacheStrategy =
  | 'cache-first'
  | 'network-first'
  | 'stale-while-revalidate'
  | 'cache-only'
  | 'network-only';

export interface CacheStrategyConfig {
  pattern: string;
  strategy: CacheStrategy;
}

export interface CacheEntry {
  url: string;
  strategy: CacheStrategy;
  timestamp: number;
  size: number;
  etag?: string;
}

export interface SyncTask {
  id: string;
  type: 'mutation' | 'fetch' | 'custom';
  payload: any;
  timestamp: number;
  retries: number;
  maxRetries: number;
}

const DEFAULT_CONFIG: OfflineConfig = {
  cacheName: 'wryxos-cache',
  cacheVersion: 2,
  assetsToCache: [
    '/',
    '/index.html',
    '/kernext_core.wasm',
    '/wryxos_core.wasm',
  ],
  strategies: [
    { pattern: '**/*.wasm', strategy: 'cache-first' },
    { pattern: '**/*.js', strategy: 'stale-while-revalidate' },
    { pattern: '**/*.css', strategy: 'stale-while-revalidate' },
    { pattern: '**/*.html', strategy: 'network-first' },
    { pattern: '**/*.json', strategy: 'network-first' },
    { pattern: '**/*', strategy: 'stale-while-revalidate' },
  ],
  maxCacheSize: 100 * 1024 * 1024, // 100 MB
  backgroundSyncEnabled: true,
};

let config = { ...DEFAULT_CONFIG };
let swRegistration: ServiceWorkerRegistration | null = null;
let isOnlineOffline =
  typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true;
const pendingSyncTasks: SyncTask[] = [];
const offlineListeners = new Set<(online: boolean) => void>();
const cacheListeners = new Set<(event: CacheEvent) => void>();
const syncHandlers = new Map<string, (payload: any) => Promise<void> | void>();
let cleanupTimer: ReturnType<typeof setInterval> | null = null;
let syncTimer: ReturnType<typeof setInterval> | null = null;

function cacheSupported(): boolean {
  return typeof caches !== 'undefined';
}

async function openCache(): Promise<Cache | null> {
  if (!cacheSupported()) return null;
  try {
    return await caches.open(`${config.cacheName}-v${config.cacheVersion}`);
  } catch {
    return null;
  }
}

/** Register a handler for `custom` sync tasks (payload.handler). */
export function registerSyncHandler(name: string, handler: (payload: any) => Promise<void> | void): () => void {
  syncHandlers.set(name, handler);
  return () => syncHandlers.delete(name);
}

export function startBackgroundTasks(): void {
  if (typeof window === 'undefined') return;
  if (!cleanupTimer) cleanupTimer = setInterval(() => void cleanupCache(), 5 * 60 * 1000);
  if (!syncTimer) syncTimer = setInterval(() => void processSyncQueue(), 30000);
}

export function stopBackgroundTasks(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer);
    cleanupTimer = null;
  }
  if (syncTimer) {
    clearInterval(syncTimer);
    syncTimer = null;
  }
}

export interface CacheEvent {
  type: 'cached' | 'updated' | 'evicted' | 'error';
  url: string;
  timestamp: number;
  error?: string;
}

function emitOfflineChange(online: boolean): void {
  for (const listener of offlineListeners) {
    try {
      listener(online);
    } catch {
      // Ignore
    }
  }
}

function emitCacheEvent(event: CacheEvent): void {
  for (const listener of cacheListeners) {
    try {
      listener(event);
    } catch {
      // Ignore
    }
  }
}

export function configureOffline(customConfig: Partial<OfflineConfig>): void {
  config = { ...config, ...customConfig };
}

export function getOfflineConfig(): OfflineConfig {
  return { ...config };
}

export function isOnline(): boolean {
  return isOnlineOffline;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  // Vite's dev server serves unhashed, constantly changing modules. Caching
  // them in a service worker causes stale-module and cache-read failures, so
  // offline caching is only available from a production build/preview.
  const isDevBuild = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  if (isDevBuild) {
    console.info(
      '[Offline] Service Worker registration is disabled in the Vite dev server; use a production build to test offline caching',
    );
    return null;
  }

  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    console.warn('[Offline] Service Worker not supported');
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });

    swRegistration = registration;

    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      if (newWorker) {
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            console.log('[Offline] New service worker available, please refresh');
            emitCacheEvent({
              type: 'updated',
              url: '/sw.js',
              timestamp: Date.now(),
            });
          }
        });
      }
    });

    console.log('[Offline] Service Worker registered:', registration.scope);
    return registration;
  } catch (error) {
    console.error('[Offline] Service Worker registration failed:', error);
    emitCacheEvent({
      type: 'error',
      url: '/sw.js',
      timestamp: Date.now(),
      error: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

export async function unregisterServiceWorker(): Promise<boolean> {
  let unregistered = false;
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
        if (await registration.unregister()) unregistered = true;
      }
    } catch {
      // Fall through to the cached registration handle.
    }
  }
  if (!unregistered && swRegistration) {
    try {
      unregistered = await swRegistration.unregister();
    } catch {
      unregistered = false;
    }
  }
  if (unregistered) swRegistration = null;
  return unregistered;
}

export function onOnlineChange(listener: (online: boolean) => void): () => void {
  offlineListeners.add(listener);
  listener(isOnlineOffline);
  return () => offlineListeners.delete(listener);
}

export function onCacheEvent(listener: (event: CacheEvent) => void): () => void {
  cacheListeners.add(listener);
  return () => cacheListeners.delete(listener);
}

// Online/offline detection
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    isOnlineOffline = true;
    emitOfflineChange(true);
    processSyncQueue();
  });

  window.addEventListener('offline', () => {
    isOnlineOffline = false;
    emitOfflineChange(false);
  });
}

// Cache management
export async function cacheAsset(url: string, response: Response): Promise<void> {
  const cache = await openCache();
  if (!cache) return;

  try {
    // Enforce maxCacheSize by evicting the oldest cache entries first.
    let incomingBytes = 0;
    try {
      incomingBytes = (await response.clone().blob()).size;
    } catch {
      incomingBytes = Number(response.headers.get('content-length') ?? 0) || 0;
    }
    if (config.maxCacheSize > 0 && incomingBytes > 0) {
      let currentBytes = await getCacheBytes(cache);
      if (currentBytes + incomingBytes > config.maxCacheSize) {
        const requests = await cache.keys();
        for (const request of requests) {
          if (currentBytes + incomingBytes <= config.maxCacheSize) break;
          const existing = await cache.match(request);
          let entryBytes = 0;
          if (existing) {
            try {
              entryBytes = (await existing.clone().blob()).size;
            } catch {
              entryBytes = Number(existing.headers.get('content-length') ?? 0) || 0;
            }
          }
          await cache.delete(request);
          currentBytes -= entryBytes;
        }
      }
    }
    await cache.put(url, response.clone());
    emitCacheEvent({ type: 'cached', url, timestamp: Date.now() });
  } catch (error) {
    emitCacheEvent({ type: 'error', url, timestamp: Date.now(), error: String(error) });
  }
}

export async function getCachedAsset(url: string): Promise<Response | undefined> {
  const cache = await openCache();
  if (!cache) return undefined;

  try {
    return await cache.match(url);
  } catch {
    return undefined;
  }
}

export async function deleteCachedAsset(url: string): Promise<boolean> {
  const cache = await openCache();
  if (!cache) return false;

  try {
    const result = await cache.delete(url);
    if (result) {
      emitCacheEvent({ type: 'evicted', url, timestamp: Date.now() });
    }
    return result;
  } catch {
    return false;
  }
}

export async function clearCache(): Promise<void> {
  if (!cacheSupported()) return;

  try {
    // Delete the active cache and any older WryxOS cache versions.
    const keys = await caches.keys();
    const prefix = `${config.cacheName}-`;
    await Promise.all(
      keys.filter((key) => key.startsWith(prefix)).map((key) => caches.delete(key)),
    );
    emitCacheEvent({ type: 'evicted', url: 'all', timestamp: Date.now() });
  } catch {
    // Ignore
  }
}

async function getCacheBytes(cache: Cache): Promise<number> {
  let total = 0;
  try {
    const requests = await cache.keys();
    for (const request of requests) {
      const response = await cache.match(request);
      if (!response) continue;
      try {
        const blob = await response.clone().blob();
        total += blob.size;
      } catch {
        const length = Number(response.headers.get('content-length') ?? 0);
        if (Number.isFinite(length)) total += length;
      }
    }
  } catch {
    // Cache contents cannot be read in this context.
  }
  return total;
}

export async function getCacheSize(): Promise<number> {
  const cache = await openCache();
  if (!cache) return 0;
  return getCacheBytes(cache);
}

// Strategy-based fetch
export async function fetchWithStrategy(url: string, strategy: CacheStrategy = 'stale-while-revalidate'): Promise<Response> {
  const cache = await openCache();
  if (!cache) {
    if (strategy === 'cache-only') throw new Error('Cache storage is not available');
    return fetch(url);
  }

  switch (strategy) {
    case 'cache-first': {
      const cached = await cache.match(url);
      if (cached) return cached;
      const network = await fetch(url);
      if (network.ok) await cache.put(url, network.clone());
      return network;
    }

    case 'network-first': {
      try {
        const network = await fetch(url);
        if (network.ok) await cache.put(url, network.clone());
        return network;
      } catch {
        const cached = await cache.match(url);
        if (cached) return cached;
        throw new Error('Network failed and no cache available');
      }
    }

    case 'stale-while-revalidate': {
      const cached = await cache.match(url);
      const networkPromise = fetch(url).then((response) => {
        if (response.ok) cache.put(url, response.clone());
        return response;
      }).catch(() => {
        // Return cached response if network fails
        return cached;
      });
      const result = await (cached || networkPromise);
      if (!result) throw new Error('No cached or network response available');
      return result;
    }

    case 'cache-only': {
      const cached = await cache.match(url);
      if (cached) return cached;
      throw new Error('Not in cache');
    }

    case 'network-only': {
      return fetch(url);
    }

    default:
      return fetch(url);
  }
}

// Background sync queue
export function queueSyncTask(task: Omit<SyncTask, 'id' | 'timestamp' | 'retries'>): string {
  const id = `sync-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const syncTask: SyncTask = {
    ...task,
    id,
    timestamp: Date.now(),
    retries: 0,
  };
  pendingSyncTasks.push(syncTask);
  return id;
}

export function getPendingSyncTasks(): SyncTask[] {
  return [...pendingSyncTasks];
}

export async function processSyncQueue(): Promise<void> {
  if (!config.backgroundSyncEnabled || !isOnlineOffline) return;

  const tasks = [...pendingSyncTasks];
  for (const task of tasks) {
    try {
      await executeSyncTask(task);
      // Remove on success
      const index = pendingSyncTasks.findIndex((t) => t.id === task.id);
      if (index >= 0) pendingSyncTasks.splice(index, 1);
    } catch (error) {
      task.retries++;
      if (task.retries >= task.maxRetries) {
        console.error('[Offline] Sync task failed permanently:', task.id, error);
        const index = pendingSyncTasks.findIndex((t) => t.id === task.id);
        if (index >= 0) pendingSyncTasks.splice(index, 1);
      }
    }
  }
}

async function executeSyncTask(task: SyncTask): Promise<void> {
  switch (task.type) {
    case 'mutation': {
      // Queued filesystem mutation: { path, content }.
      const { path, content } = task.payload ?? {};
      if (typeof path !== 'string' || typeof content !== 'string') {
        throw new Error('Mutation sync task requires payload.path and payload.content');
      }
      const { writeFile } = await import('./fs');
      await writeFile(path, content);
      break;
    }
    case 'fetch': {
      // Pre-fetch resources
      if (typeof task.payload?.url !== 'string') {
        throw new Error('Fetch sync task requires payload.url');
      }
      const response = await fetch(task.payload.url, { method: task.payload.method || 'GET' });
      if (!response.ok) throw new Error(`Fetch sync failed: ${response.status}`);
      break;
    }
    case 'custom': {
      const handlerName = task.payload?.handler;
      const handler = typeof handlerName === 'string' ? syncHandlers.get(handlerName) : undefined;
      if (!handler) {
        throw new Error(`No sync handler registered for custom task: ${String(handlerName)}`);
      }
      await handler(task.payload);
      break;
    }
  }
}

// Periodic cache cleanup
export async function cleanupCache(): Promise<void> {
  if (!cacheSupported() || !('storage' in navigator)) return;

  try {
    const estimate = await navigator.storage.estimate();
    if (!estimate.quota || !estimate.usage) return;

    const usagePercent = estimate.usage / estimate.quota;
    if (usagePercent > 0.8) {
      const cache = await openCache();
      if (!cache) return;
      // Evict oldest entries
      const keys = await cache.keys();
      const toDelete = Math.floor(keys.length * 0.2);
      for (let i = 0; i < toDelete; i++) {
        await cache.delete(keys[i]);
      }
      console.log('[Offline] Cache cleanup performed');
    }
  } catch {
    // Ignore
  }
}

// Offline-aware fetch wrapper
export async function offlineFetch(url: string, options: RequestInit = {}): Promise<Response> {
  if (isOnlineOffline) {
    try {
      const response = await fetch(url, options);
      if (response.ok) {
        const strategy = config.strategies.find((s) => url.match(new RegExp(s.pattern.replace(/\*/g, '.*'))))?.strategy || 'stale-while-revalidate';
        if (strategy !== 'network-only') {
          await cacheAsset(url, response.clone());
        }
      }
      return response;
    } catch {
      // Fall through to offline handling
    }
  }

  // Offline or network failed - try cache
  const cached = await getCachedAsset(url);
  if (cached) return cached;

  throw new Error('Offline and no cached version available');
}