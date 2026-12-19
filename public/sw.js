/**
 * Deluxe Saloon service worker.
 *
 * Registered from src/main.tsx (production only). Strategies:
 *   - Navigations / HTML: network-first, so a new deploy is picked up on
 *     the next visit; falls back to the cached app shell when offline.
 *   - Hashed build assets (/assets/*): cache-first — Vite fingerprints
 *     these filenames, so a cached copy is immutable by construction.
 *   - Same-origin images and other static files, plus Google Fonts:
 *     stale-while-revalidate.
 *   - YouTube / Spotify (embeds, APIs, previews, cover CDN): never
 *     intercepted or cached. Playback must always hit the network, and
 *     caching their responses would break streaming and their terms.
 *
 * Update behaviour: bump VERSION when this file's logic changes (or to
 * force every client to drop its caches). skipWaiting + clients.claim
 * make the new worker take over immediately; activate deletes every
 * cache that is not part of the current VERSION.
 */
const VERSION = 'v1';
const SHELL_CACHE = `deluxe-saloon-shell-${VERSION}`;
const ASSET_CACHE = `deluxe-saloon-assets-${VERSION}`;
const RUNTIME_CACHE = `deluxe-saloon-runtime-${VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, ASSET_CACHE, RUNTIME_CACHE];

// Resolved relative to the service worker scope (the GitHub Pages base
// path), so this works under /Punjabi-Deluxe-Saloon/ and at a root domain.
const SHELL_URLS = ['./', './manifest.webmanifest', './logo.svg'];

const NEVER_CACHE_HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'ytimg.com',
  'i.ytimg.com',
  'googlevideo.com',
  'spotify.com',
  'open.spotify.com',
  'api.spotify.com',
  'scdn.co',
  'i.scdn.co',
  'p.scdn.co',
];

function isNeverCacheHost(hostname) {
  return NEVER_CACHE_HOSTS.some(
    (host) => hostname === host || hostname.endsWith(`.${host}`),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Best-effort precache: one missing file must not fail the install.
      await Promise.allSettled(SHELL_URLS.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !CURRENT_CACHES.includes(key))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

// Let the page force an update (e.g. an "update available" prompt).
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      // Keep the freshest shell for offline fallback. Store under the
      // scope root as well as the request URL (?track=… deep links).
      cache.put(request, response.clone());
      cache.put(new URL('./', self.registration.scope), response.clone());
    }
    return response;
  } catch (error) {
    const cached =
      (await cache.match(request, { ignoreSearch: true })) ||
      (await cache.match(new URL('./', self.registration.scope)));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      // Opaque responses (cross-origin fonts/images without CORS) are
      // still usable from cache.
      if (response.ok || response.type === 'opaque') {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // Range requests are media streaming; never touch them.
  if (request.headers.has('range')) return;

  const url = new URL(request.url);
  if (isNeverCacheHost(url.hostname)) return;

  const sameOrigin = url.origin === self.location.origin;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (!sameOrigin) {
    // Only cache known static cross-origin assets (Google Fonts);
    // anything else (analytics, APIs) goes straight to the network.
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
      event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
    }
    return;
  }

  // Vite's fingerprinted output: immutable, cache-first forever
  // (until VERSION bumps and activate purges the old cache).
  if (url.pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  if (['image', 'style', 'script', 'font', 'manifest'].includes(request.destination)) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
  }
});
