// WryxOS offline service worker.
// Cache strategies mirror src/devzone/wryxos/system/offline.ts:
//   wasm -> cache-first, js/css -> stale-while-revalidate,
//   html/json -> network-first, everything else -> stale-while-revalidate.

const CACHE_NAME = 'wryxos-cache-v2';
const CORE_ASSETS = ['/', '/index.html', '/kernext_core.wasm', '/wryxos_core.wasm'];

function shouldBypass(url, request) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  // Never cache dev-server modules or HMR endpoints.
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/__') ||
    url.searchParams.has('t')
  ) {
    return true;
  }
  if (url.pathname === '/sw.js') return true;
  return false;
}

function strategyFor(pathname) {
  if (/\.wasm$/i.test(pathname)) return 'cache-first';
  if (/\.(js|css)$/i.test(pathname)) return 'stale-while-revalidate';
  if (/\.(html|json)$/i.test(pathname) || pathname === '/') return 'network-first';
  return 'stale-while-revalidate';
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    // SPA navigation fallback.
    if (request.mode === 'navigate') {
      const shell = (await cache.match('/index.html')) || (await cache.match('/'));
      if (shell) return shell;
    }
    throw error;
  }
}

async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(cache.put(request, copy));
      }
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('wryxos-cache-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (shouldBypass(url, request)) return;

  const strategy = strategyFor(url.pathname);
  if (strategy === 'cache-first') {
    event.respondWith(cacheFirst(request));
  } else if (strategy === 'network-first') {
    event.respondWith(networkFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request, event));
  }
});
